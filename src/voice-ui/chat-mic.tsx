"use client";

import { useEffect, useState } from "react";

import { clock, transcribeAudio, useRecorder } from "./audio";

/* The chat's microphone: speak (Darija, Arabic, French, English…), and
   Whisper writes the words into the message box. */

export type AudioTone = { wpm: number; loudness: number; silenceRatio: number; durationSec: number };

/** Prosodie mesurée localement : débit (mots de la transcription / durée),
    intensité RMS et part de silence, calculés sur le blob DÉJÀ enregistré —
    l'audio ne fait aucun voyage supplémentaire pour cette mesure. */
async function measureTone(blob: Blob, text: string): Promise<AudioTone | null> {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buffer.getChannelData(0);
    const frame = 2048;
    let sumSq = 0; let silent = 0; let frames = 0;
    for (let i = 0; i + frame <= data.length; i += frame) {
      let f = 0;
      for (let j = 0; j < frame; j += 16) f += data[i + j] * data[i + j];
      const rms = Math.sqrt(f / (frame / 16));
      sumSq += rms * rms; frames += 1;
      if (rms < 0.02) silent += 1;
    }
    await ctx.close().catch(() => undefined);
    if (!frames || buffer.duration < 2) return null;
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    return {
      wpm: words / (buffer.duration / 60),
      loudness: Math.min(1, Math.sqrt(sumSq / frames) * 3),
      silenceRatio: silent / frames,
      durationSec: buffer.duration,
    };
  } catch { return null; }
}

export function ChatMic({ onText, onAudioTone, disabled }: { onText: (text: string) => void; onAudioTone?: (tone: AudioTone) => void; disabled?: boolean }) {
  const recorder = useRecorder(5 * 60);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 6000);
    return () => clearTimeout(timer);
  }, [error]);
  useEffect(() => {
    if (recorder.error) setError(recorder.error);
  }, [recorder.error]);

  const toggle = async () => {
    if (working) return;
    if (!recorder.recording) {
      setError("");
      await recorder.start();
      return;
    }
    const blob = await recorder.stop();
    if (!blob) return;
    setWorking(true);
    try {
      const transcript = await transcribeAudio(blob, { language: "", model: "fast", task: "transcribe" }, () => undefined);
      if (transcript.text) {
        onText(transcript.text);
        if (onAudioTone) { const tone = await measureTone(blob, transcript.text); if (tone) onAudioTone(tone); }
      }
      else setError("No speech heard — try again closer to the mic.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  const label = recorder.recording ? `Stop and write it (${clock(recorder.seconds)})` : working ? "Writing it down…" : "Speak instead of typing";
  return (
    <>
      {recorder.recording ? (
        <div className="vc-voice-screen" role="dialog" aria-label="Mode vocal — Zin vous écoute">
          <div className="vc-voice-wave" aria-hidden>
            {Array.from({ length: 28 }, (_, i) => (
              <span key={i} style={{ animationDelay: `${(i % 9) * 0.09}s`, animationDuration: `${0.7 + (i % 5) * 0.11}s` }} />
            ))}
          </div>
          <p className="vc-voice-time">{clock(recorder.seconds)}</p>
          <p className="vc-voice-hint">Zin vous écoute… parlez, puis touchez l&apos;orbe pour écrire.</p>
          <button type="button" className="vc-voice-orb" onClick={() => void toggle()} aria-label="Arrêter et écrire">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
          <span className="vc-voice-stop-hint">Toucher pour arrêter ⏹</span>
        </div>
      ) : null}
      {error ? (
        <span className="rt-mic-error" role="alert" title={error}>
          {error}
        </span>
      ) : null}
      <button
        type="button"
        className={`rt-btn rt-mic${recorder.recording ? " rt-mic--on" : ""}`}
        onClick={() => void toggle()}
        disabled={disabled || working}
        aria-label={label}
        title={label}
      >
        {working ? (
          <span className="vc-spinner" aria-hidden />
        ) : recorder.recording ? (
          <span className="rt-mic-time">{clock(recorder.seconds)}</span>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        )}
      </button>
    </>
  );
}
