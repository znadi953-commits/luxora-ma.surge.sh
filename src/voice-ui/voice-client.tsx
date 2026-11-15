"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ProVoices } from "./pro-voices";
import { VOICE_PREFILL_KEY } from "./prefill";
import { useAudioLevel } from "./level";
import { VoiceLibrary, greetingFor } from "./voice-library";
import { VoiceStage } from "./voice-stage";

import { CATALOG_LANGUAGE_COUNT, EDGE_CATALOG } from "@/voice/edge-catalog";
import { ENGINES } from "@/voice/pro";

import "./voice-studio.css";

import { deliverToMontage, sendAudioToMontage, sendCuesToMontage } from "@/montage/inbox";

import {
  blobToDataUrl,
  clock,
  decodeToMono,
  downloadBlob,
  encodeWav,
  toSrt,
  transcribeAudio,
  useRecorder,
  type Transcript,
} from "./audio";

/* /voice — the voice tools of the studio, all free:
   - Speech → text: OpenAI's Whisper large-v3 (on Groq, with the router's key)
   - Text → speech: 20 ready voices (Gemini TTS, free tier)
   - Voice lab: design a voice or clone one (VoiceStudio's OmniVoice on the
     free Hugging Face GPU), with a Moroccan Darija model. */

type Voice = { id: string; label: string; gender: "female" | "male"; tone: string };
type Info = {
  whisper: boolean;
  gemini: boolean;
  voices: Voice[];
  omniLanguages: { id: string; label: string }[];
  limits: { geminiChars: number; omniChars: number };
};
type Tab = "stt" | "tts" | "lab" | "voices" | "library";
type Toast = (message: string) => void;

const STT_LANGUAGES = [
  ["", "Auto-detect"],
  ["darija", "Darija (Moroccan)"],
  ["ar", "Arabic"],
  ["fr", "French"],
  ["en", "English"],
  ["es", "Spanish"],
  ["de", "German"],
  ["it", "Italian"],
  ["pt", "Portuguese"],
  ["tr", "Turkish"],
  ["nl", "Dutch"],
] as const;

/* Darija typed with 3 / 7 / 9 inside words, the way phones write it */
const LATIN_DARIJA = /[a-z][2379]|[2379][a-z]/i;

export function VoiceClient() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("stt");
  /* one player for the library: the stage reads its level, so the wave that moves is the wave you
     are hearing, not a decoration set to a timer */
  const player = useRef<HTMLAudioElement | null>(null);
  const { ensure, read } = useAudioLevel(player);
  const [preview, setPreview] = useState<{ voice: string; name: string } | null>(null);
  const [previewBusy, setPreviewBusy] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState("");

  const hearVoice = useCallback(
    async (voiceId: string, name: string) => {
      if (previewBusy) return;
      setPreviewBusy(voiceId);
      setPreviewError("");
      try {
        const locale = voiceId.split("-").slice(0, 2).join("-");
        const response = await fetch(`/api/voice/say?${new URLSearchParams({ text: greetingFor(locale, name), voice: voiceId })}`);
        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(data?.error ?? `The voice engine answered ${response.status}.`);
        }
        const blob = await response.blob();
        const element = player.current;
        if (!element) return;
        element.src = URL.createObjectURL(blob);
        ensure();
        await element.play();
        setPreview({ voice: voiceId, name });
      } catch (caught) {
        setPreview(null);
        setPreviewError(caught instanceof Error ? caught.message : String(caught));
      } finally {
        setPreviewBusy(null);
      }
    },
    [ensure, previewBusy],
  );
  const [ttsText, setTtsText] = useState("");
  const [message, setMessage] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback<Toast>((text) => {
    setMessage(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMessage(""), 3200);
  }, []);

  useEffect(() => {
    fetch("/api/voice", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Could not load the voice tools (${response.status})`);
        setInfo(await response.json());
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  /* text sent from another page (the Insta page's "Read it aloud") */
  useEffect(() => {
    if (!info) return;
    let text: string | null = null;
    try {
      text = sessionStorage.getItem(VOICE_PREFILL_KEY);
      sessionStorage.removeItem(VOICE_PREFILL_KEY);
    } catch {
      /* storage blocked */
    }
    if (!text) return;
    setTtsText(text.slice(0, info.limits.geminiChars));
    setTab("tts");
  }, [info]);

  if (error)
    return (
      <div className="rt-page">
        <p className="rt-error">{error}</p>
        <Link href="/login" className="rt-btn">
          Sign in
        </Link>
      </div>
    );
  if (!info) return <div className="rt-page rt-muted">Loading…</div>;

  return (
    <div className="rt-page vx-page">
      <VoiceStage
        getLevel={read}
        voices={EDGE_CATALOG.length}
        languages={CATALOG_LANGUAGE_COUNT}
        engines={ENGINES.length}
        playing={preview ? preview.name : undefined}
      />
      <audio ref={player} data-testid="vx-player" preload="auto" onEnded={() => setPreview((current) => current)} />
      {previewError ? <p className="rt-error vx-preview-error">{previewError}</p> : null}

      <div className="vc-tabs" role="tablist" aria-label="Voice tools">
        {(
          [
            ["stt", "Speech → text", "Whisper"],
            ["tts", "Text → speech", "20 voices"],
            ["lab", "Voice lab", "design · clone"],
            ["voices", "Voices that work", "ladder · shaper"],
            ["library", "Library", "322 voices · preview"],
          ] as const
        ).map(([id, label, sub]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="vc-tab" onClick={() => setTab(id)}>
            <b>{label}</b>
            <span>{sub}</span>
          </button>
        ))}
      </div>

      <div hidden={tab !== "stt"}>
        <SpeechToText
          info={info}
          toast={toast}
          onRead={(text) => {
            setTtsText(text.slice(0, info.limits.geminiChars));
            setTab("tts");
          }}
        />
      </div>
      <div hidden={tab !== "tts"}>
        <TextToSpeech info={info} text={ttsText} setText={setTtsText} />
      </div>
      <div hidden={tab !== "lab"}>
        <VoiceLab info={info} toast={toast} />
      </div>
      <div hidden={tab !== "voices"}>
        <ProVoices onToast={toast} />
      </div>
      <div hidden={tab !== "library"}>
        <VoiceLibrary onPreview={(voice, name) => void hearVoice(voice, name)} busyVoice={previewBusy} current={preview?.voice ?? null} />
      </div>

      {message ? (
        <div className="rt-toast" role="status">
          {message}
        </div>
      ) : null}
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

async function convert(text: string, to: string): Promise<string> {
  const response = await fetch("/api/voice/convert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, to }),
  });
  const json = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!response.ok || !json.text) throw new Error(json.error || `Failed (${response.status})`);
  return json.text;
}

/* ─────────────── speech → text ─────────────── */

function SpeechToText({ info, toast, onRead }: { info: Info; toast: Toast; onRead: (text: string) => void }) {
  const recorder = useRecorder(30 * 60);
  const [language, setLanguage] = useState("");
  const [model, setModel] = useState("fast");
  const [task, setTask] = useState("transcribe");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Transcript | null>(null);
  const [text, setText] = useState("");
  const [converting, setConverting] = useState("");
  const [source, setSource] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const run = async (blob: Blob, name: string) => {
    setError("");
    setResult(null);
    setText("");
    setSource(name);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const transcript = await transcribeAudio(blob, { language, model, task }, setProgress, controller.signal);
      setResult(transcript);
      setText(transcript.text);
      if (!transcript.text) setError("No speech was heard in that recording.");
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setProgress("");
      abortRef.current = null;
    }
  };

  const toggleRecording = async () => {
    if (recorder.recording) {
      const blob = await recorder.stop();
      if (blob) await run(blob, "your recording");
    } else {
      setError("");
      await recorder.start();
    }
  };

  const doConvert = async (to: string) => {
    setConverting(to);
    try {
      setText(await convert(text, to));
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setConverting("");
    }
  };

  const busy = Boolean(progress);
  const base = (source.replace(/\.[^.]+$/, "") || "transcript").replace(/[^\w-]+/g, "-").slice(0, 40) || "transcript";

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>Speech → text</h2>
          <p>Record or pick an audio or video file (up to 30 minutes). Whisper large-v3 writes it down, with timings for subtitles.</p>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        {!info.whisper ? (
          <p className="rt-card-warn">
            ⚠ Whisper runs free on Groq — <Link href="/router">add your free Groq key in the Router</Link> first.
          </p>
        ) : null}

        <div className="vc-input-row">
          <button
            type="button"
            className={`rt-btn vc-mic${recorder.recording ? " vc-mic--on" : ""}`}
            disabled={busy || !info.whisper}
            onClick={() => void toggleRecording()}
          >
            <MicIcon />
            {recorder.recording ? `Stop · ${clock(recorder.seconds)}` : "Record"}
          </button>
          <span className="rt-faint">or</span>
          <button type="button" className="rt-btn" disabled={busy || recorder.recording || !info.whisper} onClick={() => fileRef.current?.click()}>
            Choose a file…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,video/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void run(file, file.name);
            }}
          />
          {busy ? (
            <button type="button" className="rt-btn rt-btn--ghost" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          ) : null}
        </div>
        {recorder.error ? <p className="rt-error">{recorder.error}</p> : null}

        <div className="vc-options">
          <label className="vc-field">
            <span>Language</span>
            <select className="rt-select" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={task === "translate"}>
              {STT_LANGUAGES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="vc-field">
            <span>Model</span>
            <select className="rt-select" value={model} onChange={(event) => setModel(event.target.value)} disabled={task === "translate"}>
              <option value="fast">Fast (large-v3 turbo)</option>
              <option value="accurate">Accurate (large-v3)</option>
            </select>
          </label>
          <label className="vc-field">
            <span>Output</span>
            <select className="rt-select" value={task} onChange={(event) => setTask(event.target.value)}>
              <option value="transcribe">Write down what is said</option>
              <option value="translate">Translate to English</option>
            </select>
          </label>
        </div>

        {progress ? (
          <p className="vc-progress">
            <span className="vc-spinner" aria-hidden /> {progress}
          </p>
        ) : null}
        {error ? <p className="rt-error">{error}</p> : null}

        {result && text ? (
          <div className="vc-result">
            <div className="vc-result-head">
              <span className="rt-faint">
                {source} · {clock(result.duration)}
                {result.language ? ` · ${result.language}` : ""}
              </span>
            </div>
            <textarea className="vc-textarea" value={text} onChange={(event) => setText(event.target.value)} rows={Math.min(14, Math.max(4, Math.ceil(text.length / 90)))} dir="auto" />
            <div className="rt-row">
              <button
                type="button"
                className="rt-btn rt-btn--sm"
                onClick={() => void navigator.clipboard?.writeText(text).then(() => toast("Copied"))}
              >
                Copy
              </button>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `${base}.txt`)}>
                .txt
              </button>
              {result.segments.length ? (
                <>
                  <button
                    type="button"
                    className="rt-btn rt-btn--sm"
                    onClick={() => downloadBlob(new Blob([toSrt(result.segments)], { type: "application/x-subrip;charset=utf-8" }), `${base}.srt`)}
                  >
                    Subtitles .srt
                  </button>
                  <button
                    type="button"
                    className="rt-btn rt-btn--sm"
                    title="Open the montage with these subtitles"
                    onClick={() => void sendCuesToMontage(result.segments).then(() => deliverToMontage("des sous-titres"))}
                  >
                    Subtitles → montage
                  </button>
                </>
              ) : null}
              <span className="vc-sep" />
              {(
                [
                  ["latin", "Latin letters"],
                  ["arabic", "Arabic letters"],
                  ["english", "→ English"],
                  ["french", "→ French"],
                ] as const
              ).map(([to, label]) => (
                <button key={to} type="button" className="rt-btn rt-btn--sm rt-btn--ghost" disabled={Boolean(converting)} onClick={() => void doConvert(to)}>
                  {converting === to ? "…" : label}
                </button>
              ))}
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onRead(text)}>
                Read it aloud →
              </button>
            </div>
            {result.segments.length > 1 ? (
              <details className="vc-segments">
                <summary>Timings ({result.segments.length} lines)</summary>
                <ol>
                  {result.segments.map((segment, index) => (
                    <li key={index}>
                      <time>{clock(segment.start)}</time>
                      <span dir="auto">{segment.text}</span>
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* ─────────────── text → speech ─────────────── */

type Clip = { url: string; blob: Blob; spoken?: string };

function useClip() {
  const [clip, setClipState] = useState<Clip | null>(null);
  const setClip = useCallback((next: Clip | null) => {
    setClipState((previous) => {
      if (previous) URL.revokeObjectURL(previous.url);
      return next;
    });
  }, []);
  return [clip, setClip] as const;
}

async function speak(body: Record<string, unknown>): Promise<Clip> {
  const response = await fetch("/api/voice/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const json = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || `Failed (${response.status})`);
  }
  /* long audio comes back as a link to Blob storage */
  if (response.headers.get("content-type")?.includes("application/json")) {
    const json = (await response.json()) as { url?: string; spoken?: string };
    if (!json.url) throw new Error("No audio came back");
    const file = await fetch(json.url);
    if (!file.ok) throw new Error(`Could not load the audio (${file.status})`);
    const blob = await file.blob();
    return { blob, url: URL.createObjectURL(blob), spoken: json.spoken };
  }
  const blob = await response.blob();
  const spoken = response.headers.get("x-spoken-text");
  return { blob, url: URL.createObjectURL(blob), spoken: spoken ? decodeURIComponent(spoken) : undefined };
}

function ClipPlayer({ clip, name }: { clip: Clip; name: string }) {
  return (
    <div className="vc-result">
      <audio className="vc-audio" src={clip.url} controls autoPlay />
      <div className="rt-row">
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => downloadBlob(clip.blob, `${name}.wav`)}>
          Download .wav
        </button>
        <button
          type="button"
          className="rt-btn rt-btn--sm rt-btn--primary"
          onClick={() => void sendAudioToMontage(clip.blob, `${name}.wav`).then(() => deliverToMontage(`la voix « ${name} »`))}
        >
          Use in a montage →
        </button>
        {clip.spoken ? (
          <span className="rt-faint" dir="auto">
            Read as: {clip.spoken.length > 160 ? `${clip.spoken.slice(0, 160)}…` : clip.spoken}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function ArabizeToggle({ text, value, onChange }: { text: string; value: boolean; onChange: (value: boolean) => void }) {
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current && LATIN_DARIJA.test(text) && !value) onChange(true);
  }, [text, value, onChange]);
  return (
    <label className="vc-check">
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => {
          touched.current = true;
          onChange(event.target.checked);
        }}
      />
      <span>Darija in Latin letters → rewrite in Arabic letters first (the accent comes out much better)</span>
    </label>
  );
}

function TextToSpeech({ info, text, setText }: { info: Info; text: string; setText: (text: string) => void }) {
  const [voice, setVoice] = useState("Kore");
  const [arabize, setArabize] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clip, setClip] = useClip();

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      setClip(await speak({ engine: "gemini", text, voice, arabize }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const women = info.voices.filter((entry) => entry.gender === "female");
  const men = info.voices.filter((entry) => entry.gender === "male");

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>Text → speech</h2>
          <p>Ready voices that read Darija, Arabic, French, English and many more (Gemini TTS, free: a few clips a minute).</p>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        {!info.gemini ? (
          <p className="rt-card-warn">
            ⚠ The voices use the free Gemini key — <Link href="/router">add it in the Router</Link>.
          </p>
        ) : null}
        <textarea
          className="vc-textarea"
          value={text}
          maxLength={info.limits.geminiChars}
          rows={6}
          dir="auto"
          placeholder="Hello! Welcome to our studio… — or any text in Arabic, French, Darija, Spanish…"
          onChange={(event) => setText(event.target.value)}
        />
        <div className="vc-options">
          <label className="vc-field">
            <span>Voice</span>
            <select className="rt-select" value={voice} onChange={(event) => setVoice(event.target.value)}>
              <optgroup label="Women">
                {women.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label} — {entry.tone}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Men">
                {men.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label} — {entry.tone}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className="vc-field vc-field--end">
            <span className="rt-faint">
              {text.length} / {info.limits.geminiChars}
            </span>
            <button type="button" className="rt-btn rt-btn--primary" disabled={busy || !text.trim() || !info.gemini} onClick={() => void run()}>
              {busy ? "Making the voice…" : "Read aloud"}
            </button>
          </div>
        </div>
        <ArabizeToggle text={text} value={arabize} onChange={setArabize} />
        {error ? <p className="rt-error">{error}</p> : null}
        {clip ? <ClipPlayer clip={clip} name={`voice-${voice.toLowerCase()}`} /> : null}
        {clip ? null : <p className="rt-faint">Tip: in Speech → text, “Read it aloud →” sends the words here.</p>}
      </div>
    </section>
  );
}

/* ─────────────── voice lab (OmniVoice) ─────────────── */

const AGES = ["Auto", "Child", "Teenager", "Young Adult", "Middle-aged", "Elderly"];
const PITCHES = ["Auto", "Very Low Pitch", "Low Pitch", "Moderate Pitch", "High Pitch", "Very High Pitch"];

function VoiceLab({ info, toast }: { info: Info; toast: Toast }) {
  const [mode, setMode] = useState<"design" | "clone">("design");
  const [language, setLanguage] = useState(info.omniLanguages[0]?.id ?? "darija");
  const [text, setText] = useState("");
  const [arabize, setArabize] = useState(false);
  const [gender, setGender] = useState("Auto");
  const [age, setAge] = useState("Auto");
  const [pitch, setPitch] = useState("Auto");
  const [whisper, setWhisper] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [reference, setReference] = useState<{ blob: Blob; url: string; seconds: number; name: string } | null>(null);
  const [referenceText, setReferenceText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clip, setClip] = useClip();
  const recorder = useRecorder(25);
  const fileRef = useRef<HTMLInputElement>(null);

  /* the reference goes up as a short 24 kHz WAV, which every model reads */
  const takeReference = async (blob: Blob, name: string) => {
    setError("");
    try {
      const samples = await decodeToMono(blob, 24_000);
      const trimmed = samples.subarray(0, 24_000 * 25);
      if (trimmed.length < 24_000 * 2) throw new Error("The recording is too short — 3 to 20 seconds of clear speech works best.");
      const wav = encodeWav(trimmed, 24_000);
      setReference((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return { blob: wav, url: URL.createObjectURL(wav), seconds: trimmed.length / 24_000, name };
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const toggleRecording = async () => {
    if (recorder.recording) {
      const blob = await recorder.stop();
      if (blob) await takeReference(blob, "your recording");
    } else await recorder.start();
  };

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = { engine: "omnivoice", mode, language, text, speed, arabize: language === "darija" && arabize };
      if (mode === "design") Object.assign(body, { gender, age, pitch, whisper });
      else {
        if (!reference) throw new Error("Record or choose the voice to clone first.");
        Object.assign(body, { reference: await blobToDataUrl(reference.blob), referenceText });
      }
      setClip(await speak(body));
      toast("Done — it used a little of today's free GPU time");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>Voice lab</h2>
          <p>
            Design a new voice or clone one from a short recording — VoiceStudio&apos;s OmniVoice engine (600+ languages, a Darija model too) on the free
            Hugging Face GPU.
          </p>
        </div>
        <div className="rt-seg" role="group" aria-label="Mode">
          <button type="button" aria-pressed={mode === "design"} onClick={() => setMode("design")}>
            Design
          </button>
          <button type="button" aria-pressed={mode === "clone"} onClick={() => setMode("clone")}>
            Clone
          </button>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="vc-options">
          <label className="vc-field">
            <span>Language</span>
            <select className="rt-select" value={language} onChange={(event) => setLanguage(event.target.value)}>
              {info.omniLanguages.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <label className="vc-field">
            <span>Speed · {speed.toFixed(2)}×</span>
            <input type="range" min={0.7} max={1.3} step={0.05} value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
          </label>
        </div>

        {mode === "design" ? (
          <div className="vc-options">
            <label className="vc-field">
              <span>Gender</span>
              <select className="rt-select" value={gender} onChange={(event) => setGender(event.target.value)}>
                {["Auto", "Male", "Female"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="vc-field">
              <span>Age</span>
              <select className="rt-select" value={age} onChange={(event) => setAge(event.target.value)}>
                {AGES.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="vc-field">
              <span>Pitch</span>
              <select className="rt-select" value={pitch} onChange={(event) => setPitch(event.target.value)}>
                {PITCHES.map((value) => (
                  <option key={value} value={value}>
                    {value.replace(" Pitch", "")}
                  </option>
                ))}
              </select>
            </label>
            <label className="vc-check vc-field--end">
              <input type="checkbox" checked={whisper} onChange={(event) => setWhisper(event.target.checked)} />
              <span>Whisper</span>
            </label>
          </div>
        ) : (
          <div className="vc-stack vc-clone">
            <div className="vc-input-row">
              <button type="button" className={`rt-btn vc-mic${recorder.recording ? " vc-mic--on" : ""}`} disabled={busy} onClick={() => void toggleRecording()}>
                <MicIcon />
                {recorder.recording ? `Stop · ${clock(recorder.seconds)}` : "Record the voice"}
              </button>
              <span className="rt-faint">or</span>
              <button type="button" className="rt-btn" disabled={busy || recorder.recording} onClick={() => fileRef.current?.click()}>
                Choose a clip…
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="audio/*,video/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void takeReference(file, file.name);
                }}
              />
            </div>
            {recorder.error ? <p className="rt-error">{recorder.error}</p> : null}
            {reference ? (
              <div className="vc-input-row">
                <audio className="vc-audio vc-audio--small" src={reference.url} controls />
                <span className="rt-faint">
                  {reference.name} · {reference.seconds.toFixed(1)} s
                </span>
              </div>
            ) : (
              <p className="rt-faint">3 to 20 seconds of one person speaking clearly, without music. Only clone voices you have permission to use.</p>
            )}
            <input
              className="rt-input"
              value={referenceText}
              dir="auto"
              placeholder="What the recording says (optional — helps the copy)"
              onChange={(event) => setReferenceText(event.target.value)}
            />
          </div>
        )}

        <textarea
          className="vc-textarea"
          value={text}
          maxLength={info.limits.omniChars}
          rows={4}
          dir="auto"
          placeholder={language === "darija" ? "Salam, ana sawt jdid… (Arabic letters work best: سلام، أنا صوت جديد…)" : "The words the new voice will say…"}
          onChange={(event) => setText(event.target.value)}
        />
        {language === "darija" ? <ArabizeToggle text={text} value={arabize} onChange={setArabize} /> : null}
        <div className="vc-input-row">
          <button type="button" className="rt-btn rt-btn--primary" disabled={busy || !text.trim() || (mode === "clone" && !reference)} onClick={() => void run()}>
            {busy ? "On the free GPU… (up to a minute)" : mode === "clone" ? "Speak with this voice" : "Make the voice"}
          </button>
          <span className="rt-faint">
            {text.length} / {info.limits.omniChars} · uses the free daily GPU time (shared with HD images and free videos)
          </span>
        </div>
        {error ? <p className="rt-error">{error}</p> : null}
        {clip ? <ClipPlayer clip={clip} name={mode === "clone" ? "cloned-voice" : "designed-voice"} /> : null}
      </div>
    </section>
  );
}
