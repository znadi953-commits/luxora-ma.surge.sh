"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { downloadBlob, encodeWav, useRecorder } from "./audio";

import { EDGE_VOICES } from "@/voice/edge-voices";
import { ELEVEN_VOICES } from "@/voice/eleven-voices";
import { CHARACTERS } from "@/voice/shape";
import { ENGINES, PERSONAS } from "@/voice/pro";

/* The voices that work, and the shaper.
 *
 * Two things, one panel:
 *
 *   ASWAT — the ladder. Five engines, in the order they are tried, each with its cost and its catch
 *   written next to it. Press "Smel3" and the request goes to /api/voice/say, which answers with
 *   audio and says in a header which engine stood up. The page repeats that header verbatim; if the
 *   good voice was spent for the day, the panel says so instead of calling the plain one a studio
 *   voice.
 *
 *   SHAPER — a voice changer on a clip you already have: record two seconds, or drop a WAV, choose a
 *   character (deep, child, radio, whisper, monster, robot, telephone) and the server shapes the
 *   samples with our own arithmetic (src/voice/shape.ts). The result plays here and downloads.
 *
 * No model, no key, no upload to anyone: /api/voice/shape reads the file, changes it, answers it.
 */

type Ladder = { id: string; label: string; seconds?: number; pieces?: number; why?: string };

/** What the keys on this deployment can actually do right now — see /api/keys. */
type KeyRow = { id: string; label: string; configured: boolean; up: boolean; why: string; powers: string[]; fix: string };

const MAX_SECONDS = 20;

/* A key that authenticates is not a key that works. This strip is the difference, in the place a
   person looks when a voice is not speaking: which key is here, what it powers, and — in the
   provider's own words — what it answered last time. */
function KeysStrip() {
  const [rows, setRows] = useState<KeyRow[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetch("/api/keys")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { keys?: KeyRow[] } | null) => {
        if (alive && data?.keys) setRows(data.keys);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!rows.length) return null;
  return (
    <section className="vc-card" data-testid="keys-strip" style={{ padding: "10px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13 }}>
        <b style={{ letterSpacing: "-0.01em" }}>l-keys</b>
        {rows.map((row) => (
          <span
            key={row.id}
            title={row.why}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 9px",
              borderRadius: 999,
              border: "1px solid var(--line-2)",
              color: row.up ? "var(--ok)" : row.configured ? "var(--warn)" : "var(--tx3)",
            }}
          >
            <i style={{ width: 6, height: 6, borderRadius: 50, background: "currentColor", display: "inline-block" }} />
            {row.label} · {row.up ? "opérationnelle" : row.configured ? "bloquée" : "absente"}
          </span>
        ))}
        <button type="button" className="rt-btn rt-btn-quiet" style={{ marginLeft: "auto", fontSize: 12 }} onClick={() => setOpen((value) => !value)}>
          {open ? "Masquer" : "Pourquoi ?"}
        </button>
      </div>
      {open ? (
        <ul style={{ margin: "10px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 8, fontSize: 12.5, color: "var(--tx2)" }}>
          {rows.map((row) => (
            <li key={row.id}>
              <b style={{ color: "var(--tx)" }}>{row.label}</b> — {row.why}
              <br />
              <span style={{ color: "var(--tx3)" }}>{row.powers.join(" · ")}</span>
              {!row.up ? (
                <>
                  <br />
                  <span style={{ color: "var(--warn)" }}>{row.fix}</span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function ProVoices({ onToast }: { onToast: (message: string) => void }) {
  const [text, setText] = useState("Salam, ana Zin. Had l-sawt keykhdem bla key, w bla ma nkhalles.");
  const [lang, setLang] = useState("darija");
  const [personaId, setPersonaId] = useState("3adi");
  const [voice, setVoice] = useState("Kore");
  /* the pro voices: an Edge neural id, or "" for "pick it from the language" */
  const [edgeVoice, setEdgeVoice] = useState("");
  /* the studio voices: an ElevenLabs id, or "" for "not chosen" */
  const [elevenVoice, setElevenVoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [heard, setHeard] = useState<Ladder | null>(null);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string>("");

  const [character, setCharacter] = useState("ghar9");
  const [clip, setClip] = useState<{ blob: Blob; seconds: number; name: string } | null>(null);
  const [shaped, setShaped] = useState<{ url: string; name: string; preset: string } | null>(null);
  const [shaping, setShaping] = useState(false);
  const recorder = useRecorder(MAX_SECONDS);

  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
      if (shaped?.url) URL.revokeObjectURL(shaped.url);
    },
    [shaped],
  );

  const say = useCallback(async () => {
    if (!text.trim()) {
      setError("Écrivez quelque chose pour que je le lise.");
      return;
    }
    setBusy(true);
    setError("");
    const started = Date.now();
    try {
      const response = await fetch(
        `/api/voice/say?text=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}&persona=${encodeURIComponent(personaId)}&voice=${encodeURIComponent(elevenVoice || edgeVoice || voice)}`,
      );
      const engine = response.headers.get("x-zin-voice-engine") ?? "";
      if (!response.ok) {
        const info = (await response.json().catch(() => ({}))) as { error?: string; device?: boolean };
        throw new Error(info.error ?? `sawt ${response.status}`);
      }
      const note = decodeURIComponent(response.headers.get("x-zin-voice-note") ?? "");
      const why = response.headers.get("x-zin-voice-why");
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(await response.blob());
      const el = audio.current ?? new Audio();
      audio.current = el;
      el.src = url.current;
      await el.play();
      setHeard({
        id: engine,
        label: note || engine,
        seconds: Number(response.headers.get("x-zin-voice-seconds") ?? 0) || undefined,
        pieces: Number(response.headers.get("x-zin-voice-pieces") ?? 0) || undefined,
        why: why ? decodeURIComponent(why) : undefined,
      });
      onToast(`Sawt: ${engine} · ${Date.now() - started} ms`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }, [text, lang, personaId, voice, edgeVoice, elevenVoice, onToast]);

  /* a clip: recorded here, or a WAV from the disk */
  const takeFile = useCallback(async (file: File | null) => {
    if (!file) return;
    setError("");
    if (file.size > 12 * 1024 * 1024) {
      setError("L-file kbir: 12 MB l-fo9.");
      return;
    }
    setClip({ blob: file, seconds: 0, name: file.name });
  }, []);

  const useRecording = useCallback(async (blob: Blob) => {
    /* the server wants a 16-bit WAV: what the microphone gives (webm/opus) is decoded here and
       written as WAV by the same helper the transcriber uses */
    try {
      const decoded = await new Promise<{ samples: Float32Array; rate: number }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("ma qritch l-recording"));
        reader.onload = async () => {
          try {
            const context = new AudioContext();
            const buffer = await context.decodeAudioData(reader.result as ArrayBuffer);
            void context.close();
            resolve({ samples: buffer.getChannelData(0), rate: buffer.sampleRate });
          } catch (caught) {
            reject(caught instanceof Error ? caught : new Error(String(caught)));
          }
        };
        reader.readAsArrayBuffer(blob);
      });
      const wav = encodeWav(decoded.samples, decoded.rate);
      setClip({ blob: wav, seconds: Number((decoded.samples.length / decoded.rate).toFixed(2)), name: "recording.wav" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const doShape = useCallback(async () => {
    if (!clip) {
      setError("Sawwet wla khtar WAV lwel.");
      return;
    }
    setShaping(true);
    setError("");
    try {
      const response = await fetch(`/api/voice/shape?preset=${encodeURIComponent(character)}`, {
        method: "POST",
        headers: { "content-type": "audio/wav" },
        body: clip.blob,
      });
      if (!response.ok) {
        const info = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(info.error ?? `shape ${response.status}`);
      }
      const blob = await response.blob();
      if (shaped?.url) URL.revokeObjectURL(shaped.url);
      const next = URL.createObjectURL(blob);
      setShaped({ url: next, name: `zin-${character}.wav`, preset: character });
      const el = audio.current ?? new Audio();
      audio.current = el;
      el.src = next;
      await el.play();
      onToast(`Sawt tbaddel: ${character}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setShaping(false);
    }
  }, [clip, character, shaped, onToast]);

  return (
    <div className="vc-pro" data-testid="pro-voices">
      <KeysStrip />
      <section className="vc-card">
        <h2>Les voix qui marchent — dans l’ordre</h2>
        <p className="vc-note">
          Cinq moteurs, essayés l’un après l’autre. La page dit lequel a parlé, pas seulement « une voix ».
        </p>
        <ol className="vc-ladder" data-testid="ladder">
          {ENGINES.map((engine, index) => (
            <li key={engine.id} data-engine={engine.id} className={heard?.id === engine.id ? "on" : undefined}>
              <b>
                {index + 1}. {engine.label}
              </b>
              <span className="vc-cost">{engine.cost}</span>
              <span className="vc-catch">{engine.catch}</span>
            </li>
          ))}
        </ol>

        <div className="vc-form">
          <label>
            <span>Le mot</span>
            <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} maxLength={1200} />
          </label>
          <div className="vc-row">
            <label>
              <span>L-lugha</span>
              <select value={lang} onChange={(event) => setLang(event.target.value)}>
                <option value="darija">Darija</option>
                <option value="arabic">3arbiya</option>
                <option value="french">Français</option>
                <option value="english">English</option>
                <option value="spanish">Español</option>
              </select>
            </label>
            <label>
              <span>Comment il parle</span>
              <select value={personaId} onChange={(event) => setPersonaId(event.target.value)}>
                {PERSONAS.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label} — {row.note}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Sawt ElevenLabs (plan majjani)</span>
              <select value={elevenVoice} onChange={(event) => setElevenVoice(event.target.value)} data-testid="eleven-voice">
                <option value="">— bla —</option>
                {ELEVEN_VOICES.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label} · {row.note}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Sawt pro (Edge neural)</span>
              <select value={edgeVoice} onChange={(event) => setEdgeVoice(event.target.value)} data-testid="edge-voice">
                <option value="">— 7asab l-logha (Amina l-darija) —</option>
                {EDGE_VOICES.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label} · {row.note}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Sawt Gemini</span>
              <select value={voice} onChange={(event) => setVoice(event.target.value)}>
                {["Kore", "Charon", "Orus", "Puck", "Fenrir", "Algenib", "Sulafat", "Zephyr", "Aoede", "Leda"].map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {/* the audio element lives in the page, not in a detached object: a person can pause it,
              and a test can see that it is really playing */}
          <audio ref={audio} data-testid="pro-audio" preload="auto" />
          <div className="vc-row">
            <button type="button" className="rt-btn" onClick={() => void say()} disabled={busy} data-testid="say">
              {busy ? "Kayqra…" : "Smel3 ↗"}
            </button>
            {heard ? (
              <span className="vc-heard" data-testid="heard">
                {heard.label}
                {heard.seconds ? ` · ${heard.seconds} s` : ""}
                {heard.pieces && heard.pieces > 1 ? ` · ${heard.pieces} 9ta3` : ""}
              </span>
            ) : null}
          </div>
          {heard?.why ? <p className="vc-why">Pourquoi pas le premier : {heard.why}</p> : null}
          {error ? <p className="rt-error">{error}</p> : null}
        </div>
      </section>

      <section className="vc-card">
        <h2>Voice changer — avec notre propre calcul</h2>
        <p className="vc-note">
          Sawwet 2–20 ta3 (wla khtar WAV), khtar character, o l-server kaybaddel l-samples: pitch b WSOLA, tone
          avec filtre, et whisper avec bruit. Rien n’est réenregistré chez personne.
        </p>
        <div className="vc-row">
          <button type="button" className="rt-btn rt-btn-quiet" onClick={() => void recorder.start()} disabled={recorder.recording}>
            {recorder.recording ? `Kaysejjel ${recorder.seconds}s` : "Sejjel"}
          </button>
          <button
            type="button"
            className="rt-btn rt-btn-quiet"
            disabled={!recorder.recording}
            onClick={async () => {
              const blob = await recorder.stop();
              if (blob) await useRecording(blob);
            }}
          >
            W9ef
          </button>
          <label className="vc-file">
            <span>Wla khtar WAV</span>
            <input type="file" accept="audio/wav,audio/x-wav,.wav" onChange={(event) => void takeFile(event.target.files?.[0] ?? null)} />
          </label>
          {clip ? (
            <span className="vc-heard" data-testid="clip">
              {clip.name}
              {clip.seconds ? ` · ${clip.seconds}s` : ""}
            </span>
          ) : null}
        </div>
        <div className="vc-chars" role="radiogroup" aria-label="Voice characters">
          {CHARACTERS.map((row) => (
            <button
              key={row.id}
              type="button"
              role="radio"
              aria-checked={character === row.id}
              className={`vc-char${character === row.id ? " on" : ""}`}
              onClick={() => setCharacter(row.id)}
              data-char={row.id}
            >
              <b>{row.label}</b>
              <span>{row.note}</span>
            </button>
          ))}
        </div>
        <div className="vc-row">
          <button type="button" className="rt-btn" onClick={() => void doShape()} disabled={shaping || !clip} data-testid="shape">
            {shaping ? "Kaybaddel…" : "Baddel l-sawt ↗"}
          </button>
          {shaped ? (
            <a className="rt-btn rt-btn-quiet" href={shaped.url} download={shaped.name} data-testid="shape-download">
              Ttéléchargi {shaped.preset}.wav
            </a>
          ) : null}
          {clip ? (
            <button
              type="button"
              className="rt-btn rt-btn-quiet"
              onClick={() => downloadBlob(clip.blob, clip.name)}
            >
              L-original
            </button>
          ) : null}
        </div>
        {recorder.error ? <p className="rt-error">{recorder.error}</p> : null}
      </section>
    </div>
  );
}
