"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { encodeFrames, stopEngine, type Phase } from "@/montage/engine";
import { deliverToMontage, sendClipToMontage } from "@/montage/inbox";
import { FPS, PALETTES, SIZES, TEMPLATES, drawFrame, duration, type Fonts, type MotionDoc, type PaletteId, type Ratio, type Template } from "@/motion/scene";
import { downloadBlob } from "@/voice-ui/audio";

import { MOTION_PREFILL_KEY } from "./prefill";

/* /motion — animated text videos for Reels and Stories (titles, kinetic
   words, lists, quotes, promos, outros), in the spirit of HeyGen's
   HyperFrames: a scene drawn from time alone, previewed live, then rendered
   frame by frame to an MP4 with the montage's in-browser FFmpeg. The free AI
   Router can write the words. */

const STORE = "motion.doc.v1";
const DEFAULT_DOC: MotionDoc = {
  template: "words",
  kicker: "",
  lines: ["I lost $500 a month", "because I never counted", "my delivery costs"],
  footer: "Comment DELIVERY for the free sheet",
  palette: "lime",
  ratio: "9:16",
  speed: 1,
};

const WRITER = `You write the words of short animated-text videos for Instagram Reels and Stories. Reply with ONLY one JSON object and nothing else — no markdown fence, no comment:
{"template":"words|title|list|quote|promo|outro","kicker":"","lines":["..."],"footer":"","palette":"lime|desert|sunset|ocean|candy|paper"}
- Write in the user's language and script (Moroccan Darija in Latin letters with 3/7/9 when they write like that, Arabic letters when they do, French, English).
- Lines are short: at most 7 words each, 1 to 8 lines. No hashtags. Emoji only if asked.
- words: kinetic text, one punchy line per screen (a hook, then 2-4 lines, the last one the payoff); footer = the ask.
- title: lines = [title, the line under it]; kicker = a small label.
- list: kicker = the list title; lines = the points (3-6).
- quote: lines = the quote; footer = who said it.
- promo: kicker = brand or shop; lines = [product, price, offer details]; footer = the ask (e.g. "Commandez maintenant · lien en bio").
- outro: lines = [the call to action]; footer = the handle (@...).
- Never invent prices, numbers or handles the user did not give: write {{price}} or @yourhandle instead.
- Palette: desert for Moroccan/traditional, paper for clean/minimal, candy for fun, ocean for calm/tech, sunset for warm/food, lime by default.`;

function loadDoc(): MotionDoc {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<MotionDoc> | null;
    return saved ? { ...DEFAULT_DOC, ...saved } : DEFAULT_DOC;
  } catch {
    return DEFAULT_DOC;
  }
}

function parseDoc(text: string, current: MotionDoc): MotionDoc | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const template = TEMPLATES.some((entry) => entry.id === raw.template) ? (raw.template as Template) : current.template;
    const lines = Array.isArray(raw.lines) ? raw.lines.map((line) => String(line)).filter(Boolean).slice(0, 12) : current.lines;
    const palette = typeof raw.palette === "string" && raw.palette in PALETTES ? (raw.palette as PaletteId) : current.palette;
    return {
      ...current,
      template,
      lines,
      kicker: typeof raw.kicker === "string" ? raw.kicker : "",
      footer: typeof raw.footer === "string" ? raw.footer : "",
      palette,
    };
  } catch {
    return null;
  }
}

async function writeWithAi(idea: string, signal: AbortSignal): Promise<string> {
  const response = await fetch("/api/router/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "auto", temperature: 0.8, messages: [{ role: "system", content: WRITER }, { role: "user", content: idea }] }),
    signal,
  });
  if (response.status === 401) throw new Error("Your session ended — open the studio and sign in again.");
  if (!response.ok || !response.body) throw new Error(`The writer failed (${response.status})`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let error = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    for (let cut = buffer.indexOf("\n\n"); cut >= 0; cut = buffer.indexOf("\n\n")) {
      const frame = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      if (!frame.startsWith("data:")) continue;
      try {
        const event = JSON.parse(frame.slice(5)) as { type?: string; text?: string; error?: string };
        if (event.type === "delta" && event.text) text += event.text;
        if (event.type === "error") error = event.error ?? "failed";
      } catch {
        /* partial */
      }
    }
  }
  if (!text && error) throw new Error(error);
  return text;
}

export function MotionClient() {
  const [doc, setDoc] = useState<MotionDoc>(DEFAULT_DOC);
  const [ready, setReady] = useState(false);
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [idea, setIdea] = useState("");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ phase: Phase; fraction: number } | null>(null);
  const [result, setResult] = useState<{ url: string; blob: Blob; seconds: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const total = useMemo(() => duration(doc), [doc]);
  const [w, h] = SIZES[doc.ratio];

  /* the document, the fonts and anything sent from the Insta page */
  useEffect(() => {
    let next = loadDoc();
    try {
      const sent = sessionStorage.getItem(MOTION_PREFILL_KEY);
      if (sent) {
        sessionStorage.removeItem(MOTION_PREFILL_KEY);
        /* drop list marks and timecodes ("0:03 - 0:07 | …") the Insta cards carry */
        const lines = sent
          .split("\n")
          .map((line) =>
            line
              .replace(/^\s*\[?\d{1,2}:\d{2}(?:\.\d+)?\s*(?:[-–—]\s*\d{1,2}:\d{2}(?:\.\d+)?)?\]?\s*[|:–—-]?\s*/, "")
              .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "")
              .trim(),
          )
          .filter(Boolean)
          .slice(0, 12);
        if (lines.length) next = { ...next, template: "words", lines, kicker: "", footer: "" };
      }
    } catch {
      /* storage blocked */
    }
    setDoc(next);
    setReady(true);
    const root = document.querySelector(".rt");
    const latin = (root ? getComputedStyle(root).getPropertyValue("--font-ohf-inter") : "").trim() || "Inter";
    const set: Fonts = { latin, arabic: '"IBM Plex Sans Arabic"' };
    void Promise.all([
      document.fonts.load(`800 40px ${latin}`, "Aa"),
      document.fonts.load(`700 40px "IBM Plex Sans Arabic"`, "مرحبا"),
    ])
      .catch(() => undefined)
      .then(() => setFonts(set));
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(doc));
    } catch {
      /* full */
    }
  }, [ready, doc]);

  /* live preview */
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !fonts) return;
    canvas.width = w;
    canvas.height = h;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (playing) {
        timeRef.current = (timeRef.current + (now - last) / 1000) % (total + 0.6);
        setTime(timeRef.current);
      }
      last = now;
      drawFrame(ctx, doc, Math.min(timeRef.current, total), fonts);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [doc, fonts, playing, total, w, h]);

  const patch = (next: Partial<MotionDoc>) => {
    setDoc((current) => ({ ...current, ...next }));
    setResult(null);
  };

  const write = useCallback(async () => {
    if (!idea.trim() || writing) return;
    setWriting(true);
    setError("");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const text = await writeWithAi(idea.trim(), controller.signal);
      const parsed = parseDoc(text, doc);
      if (!parsed) throw new Error("The AI answer was not usable — try again or write the lines yourself.");
      setDoc(parsed);
      setResult(null);
      timeRef.current = 0;
      setPlaying(true);
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWriting(false);
      abortRef.current = null;
    }
  }, [idea, writing, doc]);

  const exportVideo = useCallback(async () => {
    if (!fonts || progress) return;
    setError("");
    setResult(null);
    setPlaying(false);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const frames = Math.round(total * FPS);
    setProgress({ phase: "engine", fraction: 0 });
    try {
      const blob = await encodeFrames(
        frames,
        async (index) => {
          drawFrame(ctx, doc, index / FPS, fonts);
          return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw a frame"))), "image/jpeg", 0.92));
        },
        FPS,
        (phase, fraction) => setProgress({ phase, fraction }),
      );
      setResult({ url: URL.createObjectURL(blob), blob, seconds: total });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setProgress(null);
    }
  }, [fonts, progress, w, h, total, doc]);

  const template = TEMPLATES.find((entry) => entry.id === doc.template)!;
  const phaseLabel = progress
    ? progress.phase === "engine"
      ? `Loading the video engine… ${Math.round(progress.fraction * 100)}%`
      : progress.phase === "files"
        ? `Drawing frames… ${Math.round(progress.fraction * 100)}%`
        : `Encoding MP4… ${Math.round(progress.fraction * 100)}%`
    : "";

  return (
    <div className="rt-page mo-page">
      <div className="rt-hero">
        <div>
          <h1>Motion</h1>
          <p>
            Animated text videos for Reels and Stories — titles, kinetic words, lists, quotes, promos — previewed live and saved as MP4 right in your browser, in the spirit of{" "}
            <a href="https://github.com/heygen-com/hyperframes" target="_blank" rel="noreferrer noopener">
              HyperFrames
            </a>
            . Free, Arabic and Darija included.
          </p>
        </div>
      </div>

      <div className="mo-layout">
        <div className="mo-stage-col">
          <div className="mo-stage" data-ratio={doc.ratio}>
            <canvas ref={canvasRef} style={{ aspectRatio: `${w} / ${h}` }} aria-label="Preview" />
          </div>
          <div className="mo-transport">
            <button type="button" className="rt-btn rt-btn--sm" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause" : "Play"}>
              {playing ? "❚❚" : "▶"}
            </button>
            <input
              type="range"
              min={0}
              max={total}
              step={0.01}
              value={Math.min(time, total)}
              onChange={(event) => {
                setPlaying(false);
                timeRef.current = Number(event.target.value);
                setTime(timeRef.current);
              }}
              aria-label="Time"
            />
            <span className="rt-faint">
              {Math.min(time, total).toFixed(1)} / {total.toFixed(1)} s
            </span>
          </div>
        </div>

        <div className="mo-controls">
          <section className="rt-card">
            <h3 className="mo-h">✨ Write it with AI</h3>
            <div className="mo-ai">
              <input
                className="rt-input"
                dir="auto"
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void write();
                }}
                placeholder="e.g. promo for argan soap at 49 MAD, delivery in Casablanca"
              />
              {writing ? (
                <button type="button" className="rt-btn" onClick={() => abortRef.current?.abort()}>
                  Stop
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--primary" disabled={!idea.trim()} onClick={() => void write()}>
                  Write
                </button>
              )}
            </div>
          </section>

          <section className="rt-card">
            <h3 className="mo-h">Style</h3>
            <div className="mo-chips" role="radiogroup" aria-label="Template">
              {TEMPLATES.map((entry) => (
                <button key={entry.id} type="button" role="radio" aria-checked={doc.template === entry.id} className="ig-skill" onClick={() => patch({ template: entry.id })}>
                  {entry.label}
                </button>
              ))}
            </div>
            <p className="rt-faint mo-hint">{template.hint}</p>
            <div className="mo-palettes" role="radiogroup" aria-label="Colours">
              {(Object.keys(PALETTES) as PaletteId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={doc.palette === id}
                  className="mo-swatch"
                  title={PALETTES[id].name}
                  style={{ background: `linear-gradient(135deg, ${PALETTES[id].bg[0]}, ${PALETTES[id].bg[2]})`, color: PALETTES[id].accent }}
                  onClick={() => patch({ palette: id })}
                >
                  Aa
                </button>
              ))}
            </div>
            <div className="mo-row">
              <label className="ig-option">
                <span>Format</span>
                <select className="rt-select" value={doc.ratio} onChange={(event) => patch({ ratio: event.target.value as Ratio })}>
                  <option value="9:16">9:16 · Reel / Story</option>
                  <option value="1:1">1:1 · Post</option>
                  <option value="16:9">16:9 · YouTube</option>
                </select>
              </label>
              <label className="ig-option">
                <span>Speed · {doc.speed.toFixed(1)}×</span>
                <input type="range" min={0.7} max={1.5} step={0.1} value={doc.speed} onChange={(event) => patch({ speed: Number(event.target.value) })} />
              </label>
            </div>
          </section>

          <section className="rt-card">
            <h3 className="mo-h">Words</h3>
            <label className="ig-voice-field">
              <span>{template.kicker}</span>
              <input className="rt-input" dir="auto" value={doc.kicker} onChange={(event) => patch({ kicker: event.target.value })} />
            </label>
            <label className="ig-voice-field">
              <span>{template.lines}</span>
              <textarea className="vc-textarea" dir="auto" rows={5} value={doc.lines.join("\n")} onChange={(event) => patch({ lines: event.target.value.split("\n") })} />
            </label>
            <label className="ig-voice-field">
              <span>{template.footer}</span>
              <input className="rt-input" dir="auto" value={doc.footer} onChange={(event) => patch({ footer: event.target.value })} />
            </label>
          </section>

          <section className="rt-card mo-export">
            {progress ? (
              <>
                <div className="mt-bar mo-bar">
                  <i style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
                </div>
                <p className="rt-muted">{phaseLabel}</p>
                <button
                  type="button"
                  className="rt-btn"
                  onClick={() => {
                    stopEngine();
                    setProgress(null);
                  }}
                >
                  Stop
                </button>
              </>
            ) : (
              <button type="button" className="rt-btn rt-btn--primary" disabled={!fonts} onClick={() => void exportVideo()}>
                🎞️ Make the MP4 ({total.toFixed(1)} s · {w}×{h})
              </button>
            )}
            {result ? (
              <div className="mo-result">
                <video src={result.url} controls playsInline loop muted />
                <div className="ig-actions">
                  <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => downloadBlob(result.blob, `motion-${Date.now()}.mp4`)}>
                    ⬇ Download MP4
                  </button>
                  <button
                    type="button"
                    className="rt-btn rt-btn--sm"
                    onClick={() => {
                      void sendClipToMontage(result.blob, `Motion · ${template.label}.mp4`, result.seconds).then(() => {
                        /* la section « Texte animé » est sur la même page que l'éditeur : un
                           `location.href` rechargeait tout et renvoyait en haut du hub. */
                        deliverToMontage(`Motion · ${template.label}`);
                      });
                    }}
                  >
                    🎬 Use in Montage (add voice, music, clips)
                  </button>
                </div>
              </div>
            ) : null}
            {error ? <p className="rt-error">⚠ {error}</p> : null}
            <p className="rt-faint mo-hint">Made on this device: the first MP4 downloads the 32 MB video engine once, then it is cached.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
