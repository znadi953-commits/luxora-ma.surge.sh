"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { CREW, VOICE_LANGS, type Crew, type VoiceLang } from "@/equipe/crew";

/* L'équipe — quatre visages, quatre ordres, une voix.
 *
 * Ce que fait cette page, sans détour : vous cliquez un ordre, l'agent **exécute une vraie fonction**
 * du dépôt (voir /api/equipe), et sa bulle affiche le résultat. Puis il le **lit à voix haute**, dans
 * la langue choisie — français, anglais ou arabe, jamais darija : une voix de synthèse qui imite un
 * dialecte qu'elle ne parle pas est une caricature, pas un service.
 *
 * Ce qu'elle ne fait pas : aucun modèle de langage, aucune réponse inventée. Si l'action échoue, la
 * bulle affiche l'échec tel quel.
 */

type Reply = { line?: string; error?: string; detail?: unknown };

const SPEAK_LABEL: Record<Lang, string> = { fr: "Écouter", en: "Listen", ar: "استمع" };
const STOP_LABEL: Record<Lang, string> = { fr: "Arrêter", en: "Stop", ar: "إيقاف" };

export function EquipeClient({ lang }: { lang: Lang }) {
  const [lines, setLines] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>(lang === "ar" ? "ar" : lang === "en" ? "en" : "fr");
  const [loaded, setLoaded] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => setLoaded(true), []);

  const speak = useCallback(
    (agent: Crew, text: string) => {
      if (!text) return;
      audio.current?.pause();
      const url = `/api/voice/say?text=${encodeURIComponent(text.slice(0, 400))}&lang=${voiceLang}`;
      const player = new Audio(url);
      audio.current = player;
      setSpeaking(agent.id);
      player.onended = () => setSpeaking(null);
      player.onerror = () => setSpeaking(null);
      void player.play().catch(() => setSpeaking(null));
    },
    [voiceLang],
  );

  const stop = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    setSpeaking(null);
  }, []);

  const run = useCallback(
    async (agent: Crew, action: string) => {
      setBusy(`${agent.id}:${action}`);
      setLines((current) => ({ ...current, [agent.id]: "" }));
      stop();
      try {
        const response = await fetch("/api/equipe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ agent: agent.id, action }),
        });
        const data = (await response.json()) as Reply;
        const line = data.line ?? data.error ?? "Je n'ai rien obtenu — et je ne vais pas inventer une réponse.";
        setLines((current) => ({ ...current, [agent.id]: line }));
        speak(agent, line);
      } catch (error) {
        setLines((current) => ({ ...current, [agent.id]: `L'appel a échoué : ${(error as Error).message}` }));
      } finally {
        setBusy(null);
      }
    },
    [speak, stop],
  );

  return (
    <div className={`zeq-root ${loaded ? "is-live" : ""}`}>
      <div className="zeq-voice">
        <span className="zeq-voice-label">Voix</span>
        {VOICE_LANGS.map((code) => (
          <button
            key={code}
            type="button"
            className={`zeq-voice-btn ${voiceLang === code ? "is-on" : ""}`}
            onClick={() => setVoiceLang(code)}
            aria-pressed={voiceLang === code}
          >
            {code.toUpperCase()}
          </button>
        ))}
        <span className="zeq-voice-note">
          fr · en · ar — pas de darija : une voix qui imite un dialecte qu&apos;elle ne parle pas est une caricature.
        </span>
      </div>

      <div className="zeq-grid">
        {CREW.map((agent) => {
          const line = lines[agent.id] ?? agent.hello[lang];
          const isBusy = busy?.startsWith(`${agent.id}:`);
          const isSpeaking = speaking === agent.id;
          return (
            <article key={agent.id} className="zeq-agent" data-agent={agent.id} data-speaking={isSpeaking || undefined}>
              <div className="zeq-bubble">
                <p className="zeq-line">{isBusy ? "…" : line}</p>
                <button
                  type="button"
                  className="zeq-listen"
                  onClick={() => (isSpeaking ? stop() : speak(agent, line))}
                  aria-label={isSpeaking ? STOP_LABEL[lang] : SPEAK_LABEL[lang]}
                >
                  {isSpeaking ? "■" : "▶"} {isSpeaking ? STOP_LABEL[lang] : SPEAK_LABEL[lang]}
                </button>
              </div>

              <div className="zeq-face">
                <span className={`zeq-halo ${isSpeaking ? "is-speaking" : ""}`} aria-hidden="true" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={agent.portrait} alt={`${agent.name}, ${agent.role[lang]}`} width={320} height={320} loading="eager" decoding="async" />
              </div>

              <h3 className="zeq-name">{agent.name}</h3>
              <p className="zeq-role">{agent.role[lang]}</p>
              <p className="zeq-can">{agent.can[lang]}</p>
              <p className="zeq-cannot">{agent.cannot[lang]}</p>

              <div className="zeq-actions">
                {agent.actions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    className="zeq-action"
                    disabled={Boolean(busy)}
                    title={action.runs}
                    onClick={() => void run(agent, action.id)}
                  >
                    {busy === `${agent.id}:${action.id}` ? "…" : action.label[lang]}
                  </button>
                ))}
              </div>
              <p className="zeq-runs">{agent.actions.map((action) => action.runs).join(" · ")}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
