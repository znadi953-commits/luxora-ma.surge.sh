"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { clock, transcribeAudio, useRecorder } from "./audio";
import "./chat-mic.css";

/* Le microphone du chat (/chat connecté ET mode essai invité) :
   1. Rendu en Portal (`document.body`) pour ne jamais être piégé par le
      `backdrop-filter` de `.rt-composer-box`.
   2. Vraie barre d'onde réactive au volume du micro (`recorder.level`) +
      aperçu en direct Web Speech API quand le navigateur l'offre.
   3. Choix rapide de la langue (Auto · الدارجة · Darija Latin · FR · EN) +
      3 gestes clairs : Annuler (✕), Arrêter & écrire (⏹), ou Envoyer direct (↑).
   4. Double moteur : Whisper / Gemini côté serveur pour les comptes connectés,
      et repli transparent sur Web Speech API (invités sans compte ou hors forfait). */

export type AudioTone = { wpm: number; loudness: number; silenceRatio: number; durationSec: number };

type MicLang = "" | "darija" | "latin" | "fr" | "en";

const MIC_LANGS: { id: MicLang; label: string; speechTag: string }[] = [
  { id: "", label: "Auto", speechTag: "fr-FR" },
  { id: "darija", label: "الدارجة", speechTag: "ar-MA" },
  { id: "latin", label: "Darija (Latin)", speechTag: "ar-MA" },
  { id: "fr", label: "FR", speechTag: "fr-FR" },
  { id: "en", label: "EN", speechTag: "en-US" },
];

type BrowserSpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechCtor(): (new () => BrowserSpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRec;
    webkitSpeechRecognition?: new () => BrowserSpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

async function measureTone(blob: Blob, text: string): Promise<AudioTone | null> {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buffer.getChannelData(0);
    const frame = 2048;
    let sumSq = 0;
    let silent = 0;
    let frames = 0;
    for (let i = 0; i + frame <= data.length; i += frame) {
      let f = 0;
      for (let j = 0; j < frame; j += 16) f += data[i + j]! * data[i + j]!;
      const rms = Math.sqrt(f / (frame / 16));
      sumSq += rms * rms;
      frames += 1;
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
  } catch {
    return null;
  }
}

export function ChatMic({
  onText,
  onSend,
  onAudioTone,
  disabled,
  guest = false,
  className,
}: {
  onText: (text: string) => void;
  onSend?: (text: string) => void;
  onAudioTone?: (tone: AudioTone) => void;
  disabled?: boolean;
  guest?: boolean;
  className?: string;
}) {
  const recorder = useRecorder(5 * 60);
  const [mounted, setMounted] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [micLang, setMicLang] = useState<MicLang>("");
  const [livePreview, setLivePreview] = useState("");
  const liveRef = useRef("");
  const speechRef = useRef<BrowserSpeechRec | null>(null);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem("zin_mic_lang") as MicLang | null;
      if (saved && MIC_LANGS.some((l) => l.id === saved)) setMicLang(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 7000);
    return () => clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (recorder.error) setError(recorder.error);
  }, [recorder.error]);

  const stopBrowserSpeech = () => {
    try {
      speechRef.current?.stop();
    } catch {
      /* ignore */
    }
    speechRef.current = null;
  };

  const startBrowserSpeech = (langChoice: MicLang) => {
    stopBrowserSpeech();
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      const entry = MIC_LANGS.find((l) => l.id === langChoice) ?? MIC_LANGS[0]!;
      rec.lang = langChoice === "" ? (navigator.language || entry.speechTag) : entry.speechTag;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const parts: string[] = [];
        for (let i = 0; i < e.results.length; i++) {
          const piece = e.results[i]?.[0]?.transcript ?? "";
          if (piece) parts.push(piece.trim());
        }
        const joined = parts.join(" ").replace(/\s+/g, " ").trim();
        liveRef.current = joined;
        setLivePreview(joined);
      };
      rec.onerror = () => undefined;
      rec.onend = () => undefined;
      speechRef.current = rec;
      rec.start();
    } catch {
      speechRef.current = null;
    }
  };

  const beginRecording = async () => {
    if (working) return;
    setError("");
    setLivePreview("");
    liveRef.current = "";
    const ok = await recorder.start();
    if (ok) startBrowserSpeech(micLang);
  };

  const cancelRecording = () => {
    stopBrowserSpeech();
    setLivePreview("");
    liveRef.current = "";
    recorder.cancel();
  };

  const finishRecording = async (sendImmediately: boolean) => {
    if (working) return;
    stopBrowserSpeech();
    const fallbackSpeech = liveRef.current.trim();
    const blob = await recorder.stop();
    setLivePreview("");
    liveRef.current = "";

    const deliver = async (finalText: string, sourceBlob: Blob | null) => {
      const cleaned = finalText.trim();
      if (!cleaned) {
        setError("Aucun son détecté — parlez plus près du micro puis réessayez.");
        return;
      }
      if (onAudioTone && sourceBlob) {
        const tone = await measureTone(sourceBlob, cleaned);
        if (tone) onAudioTone(tone);
      }
      if (sendImmediately && onSend) {
        onSend(cleaned);
      } else {
        onText(cleaned);
      }
    };

    // En mode invité sans compte : zéro appel facturé, transcription navigateur directe
    if (guest) {
      if (fallbackSpeech) {
        await deliver(fallbackSpeech, blob);
      } else {
        setError("Votre navigateur n'a pas transcrit la voix en mode invité — connectez-vous pour activer Whisper & Gemini Darija.");
      }
      return;
    }

    if (!blob) {
      if (fallbackSpeech) await deliver(fallbackSpeech, null);
      return;
    }

    setWorking(true);
    try {
      const transcript = await transcribeAudio(blob, { language: micLang, model: "fast", task: "transcribe" }, () => undefined);
      const chosen = transcript.text?.trim() || fallbackSpeech;
      await deliver(chosen, blob);
    } catch (caught) {
      if (fallbackSpeech) {
        await deliver(fallbackSpeech, blob);
      } else {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setWorking(false);
    }
  };

  const changeLang = (next: MicLang) => {
    setMicLang(next);
    try {
      localStorage.setItem("zin_mic_lang", next);
    } catch {
      /* ignore */
    }
    if (recorder.recording) startBrowserSpeech(next);
  };

  // Clavier : Échap annule, Entrée valide l'enregistrement
  useEffect(() => {
    if (!recorder.recording) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelRecording();
      } else if (e.key === "Enter") {
        e.preventDefault();
        void finishRecording(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recording, micLang]);

  const label = recorder.recording
    ? `Arrêter et écrire (${clock(recorder.seconds)})`
    : working
      ? "Transcription en cours…"
      : "Parler au micro (Darija, AR, FR, EN)";

  const overlay =
    mounted && recorder.recording
      ? createPortal(
          <div className="vc-voice-screen" role="dialog" aria-modal="true" aria-label="Mode vocal — Zin vous écoute">
            <div className="vc-voice-langs" role="group" aria-label="Langue du microphone">
              {MIC_LANGS.map((item) => (
                <button
                  key={item.id || "auto"}
                  type="button"
                  className={`vc-voice-lang${micLang === item.id ? " vc-voice-lang--on" : ""}`}
                  onClick={() => changeLang(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="vc-voice-wave" aria-hidden>
              {Array.from({ length: 28 }, (_, i) => {
                const centerDist = Math.abs(i - 13.5) / 13.5;
                const boost = Math.max(0.14, Math.min(1, recorder.level * (1.35 - centerDist * 0.75) + 0.12));
                return (
                  <span
                    key={i}
                    style={{
                      height: `${Math.round(boost * 100)}%`,
                      opacity: 0.45 + boost * 0.55,
                      transition: "height 90ms ease-out, opacity 90ms ease-out",
                      animation: recorder.level > 0.03 ? "none" : undefined,
                      animationDelay: `${(i % 9) * 0.09}s`,
                    }}
                  />
                );
              })}
            </div>

            <p className="vc-voice-time">{clock(recorder.seconds)}</p>
            <p className="vc-voice-hint">
              {livePreview
                ? `« ${livePreview.slice(-140)} »`
                : " هضر دابا بالدارجة، العربية أو الفرنسية… وكليكي الدائرة باش يكتبها فالشات"}
            </p>

            <div className="vc-voice-actions">
              <button type="button" className="vc-voice-cancel" onClick={cancelRecording} aria-label="Annuler l'enregistrement">
                ✕ Annuler
              </button>

              <button type="button" className="vc-voice-orb" onClick={() => void finishRecording(false)} aria-label="Arrêter et écrire dans le chat">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <rect x="7" y="7" width="10" height="10" rx="2.4" />
                </svg>
              </button>

              {onSend ? (
                <button type="button" className="vc-voice-send" onClick={() => void finishRecording(true)} aria-label="Arrêter et envoyer directement">
                  Envoyer ↑
                </button>
              ) : null}
            </div>

            <span className="vc-voice-stop-hint">Touchez ⏹ pour écrire dans la barre · Entrée = écrire · Échap = annuler</span>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {overlay}
      {error ? (
        <span className="rt-mic-error" role="alert" title={error}>
          {error}
        </span>
      ) : null}
      <button
        type="button"
        className={className ?? `rt-btn rt-mic${recorder.recording ? " rt-mic--on" : ""}`}
        onClick={() => void (recorder.recording ? finishRecording(false) : beginRecording())}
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
