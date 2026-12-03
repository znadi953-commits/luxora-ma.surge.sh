"use client";

import { useState } from "react";

import { CHAT_PREFILL_KEY, type ChatPrefill } from "@/router-ui/prefill";
import { clock, transcribeAudio, useRecorder } from "@/voice-ui/audio";

/* La barre de chat du hero, copiée de l'affiche : rectangle sombre arrondi,
   halo orange à gauche, halo bleu/violet à droite, ligne de chips en bas —
   + , mode (Normal / DeepThink / Site / Image / Vidéo), Voice (le micro
   transcrit ici même), et l'envoi dégradé. Tout est fonctionnel : le texte
   part dans le vrai chat via le prefill (sessionStorage). */

type ModeId = "normal" | "deepthink" | "site" | "image" | "video";
const MODES: { id: ModeId; label: string; icon: string }[] = [
  { id: "normal", label: "Normal", icon: "🌀" },
  { id: "deepthink", label: "DeepThink", icon: "🧠" },
  { id: "site", label: "Site / App", icon: "🌐" },
  { id: "image", label: "Image", icon: "🖼️" },
  { id: "video", label: "Vidéo", icon: "🎬" },
];

export function HeroChatBar() {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<ModeId>("normal");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const recorder = useRecorder(5 * 60);

  const go = (send: boolean) => {
    const raw = text.trim();
    const value =
      mode === "deepthink" && raw
        ? `[Mode DeepThink — raisonne en profondeur, étape par étape, avant de répondre]\n${raw}`
        : raw;
    const prefill: ChatPrefill = {
      text: value,
      send: send && Boolean(value),
      mode: mode === "site" ? "site" : mode === "image" ? "image" : mode === "video" ? "video" : "auto",
    };
    try {
      sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify(prefill));
    } catch {
      /* sessionStorage indisponible : le chat s'ouvrira vide */
    }
    window.location.href = "/chat";
  };

  const toggleVoice = async () => {
    setError("");
    if (!recorder.recording) {
      await recorder.start();
      return;
    }
    const blob = await recorder.stop();
    if (!blob) return;
    setWorking(true);
    try {
      const result = await transcribeAudio(blob, { language: "", model: "fast", task: "transcribe" }, () => undefined);
      if (result.text) setText((prev) => (prev.trim() ? `${prev.trimEnd()} ${result.text}` : result.text));
      else setError("Aucune parole entendue — réessayez plus près du micro.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="lx-herobar-wrap">
      <form
        className="lx-herobar2"
        onSubmit={(event) => {
          event.preventDefault();
          go(true);
        }}
      >
        <div className="lx-herobar2-glow lx-herobar2-glow--left" aria-hidden />
        <div className="lx-herobar2-glow lx-herobar2-glow--right" aria-hidden />
        <label className="lx-herobar2-inputrow">
          <span className="lx-herobar2-caret" aria-hidden />
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Ask anything… / سول على أي حاجة"
            aria-label="اكتب طلبك لـ ZIN"
          />
        </label>
        <div className="lx-herobar2-row">
          <button type="button" className="lx-herobar2-plus" aria-label="محادثة جديدة في الشات" title="Conversation nouvelle" onClick={() => go(false)}>
            +
          </button>
          <label className="lx-herobar2-chip">
            <span aria-hidden>{MODES.find((item) => item.id === mode)?.icon}</span>
            <select value={mode} onChange={(event) => setMode(event.target.value as ModeId)} aria-label="Mode">
              {MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <span aria-hidden>▾</span>
          </label>
          <span className="lx-herobar2-spacer" />
          {recorder.error ? <span className="lx-herobar2-error">{recorder.error}</span> : null}
          <button
            type="button"
            className="lx-herobar2-chip lx-herobar2-voice"
            data-on={recorder.recording}
            onClick={() => void toggleVoice()}
            disabled={working}
            aria-label={recorder.recording ? "Arrêter et transcrire" : "Parler au lieu d'écrire"}
            title={recorder.recording ? "Arrêter et écrire" : "Voice — parler au lieu d'écrire"}
          >
            <span aria-hidden>{working ? "…" : recorder.recording ? "⏺" : "🎙️"}</span>
            {recorder.recording ? clock(recorder.seconds) : "Voice"}
          </button>
          <button type="submit" className="lx-herobar2-send" aria-label="أرسل وافتح الشات" title="Envoyer et ouvrir le chat">
            ➤
          </button>
        </div>
      </form>
      {error ? (
        <p className="lx-herobar2-note" role="alert">
          ⚠ {error}
        </p>
      ) : null}
    </div>
  );
}
