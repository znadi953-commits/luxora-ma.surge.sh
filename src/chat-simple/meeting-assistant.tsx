"use client";

import { useState } from "react";

import { clock, transcribeAudio, useRecorder } from "@/voice-ui/audio";

/* Claude Meetings (Anthropic, nov. 2026) — version Zin, sans rejoindre
   d'appel vidéo : on enregistre la réunion (ou la discussion) ici, Whisper /
   Gemini la transcrit, et le chat reçoit la transcription avec une consigne
   « notes + décisions + actions ». L'audio ne quitte l'appareil que pour la
   transcription, comme le micro du chat. */

export function MeetingAssistant({ onTranscript, onClose }: { onTranscript: (text: string) => void; onClose: () => void }) {
  const recorder = useRecorder(30 * 60);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const stopAndWrite = async () => {
    const blob = await recorder.stop();
    if (!blob) return;
    setWorking(true);
    setError("");
    try {
      const result = await transcribeAudio(blob, { language: "", model: "fast", task: "transcribe" }, () => undefined);
      if (!result.text) {
        setError("Aucune parole entendue — rapprochez-vous du micro et réessayez.");
        return;
      }
      onTranscript(
        `Voici la transcription d'une réunion. Fais-en des notes professionnelles : 1) Résumé en 5 lignes, 2) Décisions prises, 3) Actions à faire (qui / quoi / quand, seulement si c'est dit), 4) Points ouverts. Réponds dans la langue de la transcription.\n\n--- TRANSCRIPTION ---\n${result.text}`,
      );
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="Assistant de réunion" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="rt-modal-card">
        <div className="rt-modal-head">
          <b>🎙️ Réunion — notes automatiques</b>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="rt-modal-body">
          <p className="rt-faint" style={{ fontSize: 13, lineHeight: 1.6, marginTop: 0 }}>
            Inspiré de <b>Claude Meetings</b> (Anthropic) — ici sans rejoindre votre appel : lancez l&apos;enregistrement pendant la
            réunion (30 min max), arrêtez, et Zin écrit la transcription puis prépare les <b>notes, décisions et actions</b> dans le chat.
          </p>
          {error ? (
            <p className="rt-mic-error" role="alert" style={{ display: "block", marginBottom: 10 }}>
              {error}
            </p>
          ) : null}
          {recorder.error ? (
            <p className="rt-mic-error" role="alert" style={{ display: "block", marginBottom: 10 }}>
              {recorder.error}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {!recorder.recording ? (
              <button type="button" className="rt-btn rt-btn--primary" onClick={() => void recorder.start()} disabled={working}>
                {working ? "Transcription…" : "⏺ Commencer l'enregistrement"}
              </button>
            ) : (
              <button type="button" className="rt-btn rt-mic--on" onClick={() => void stopAndWrite()} style={{ width: "auto", padding: "0 14px" }}>
                ⏹ Arrêter et écrire les notes ({clock(recorder.seconds)})
              </button>
            )}
            <span className="rt-faint" style={{ fontSize: 12 }}>Le micro doit rester sur cette page pendant la réunion.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
