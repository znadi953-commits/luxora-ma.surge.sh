"use client";

import { useEffect, useState } from "react";

import { clock, transcribeAudio, useRecorder } from "./audio";

/* The chat's microphone: speak (Darija, Arabic, French, English…), and
   Whisper writes the words into the message box. */

export function ChatMic({ onText, disabled }: { onText: (text: string) => void; disabled?: boolean }) {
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
      if (transcript.text) onText(transcript.text);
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
