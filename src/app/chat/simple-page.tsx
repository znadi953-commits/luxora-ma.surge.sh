"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { useSession } from "@/app-shell/session-store";
import { ChatClient } from "@/router-ui/chat-client";
import { ChatMic } from "@/voice-ui/chat-mic";
import { AiTransparencyBar } from "@/handoff/human-handoff";

import "@/router-ui/router-ui.css";
import { AgentMenu } from "@/chat-simple/agent-menu";
import { ChatAgentHub } from "@/chatagent/hub";
import { DarijaOnboarding } from "@/chat-simple/darija-onboarding";
import { LiveButton } from "@/chat-simple/live-button";
import { SiteMenu } from "@/chat-simple/site-menu";
import { LogoutButton } from "@/chat-simple/logout-button";

import "@/chat-simple/simple.css";

type Turn = { role: "user" | "assistant"; content: string; pending?: boolean };

/* /chat — le chat complet du studio, en blanc (comme la photo).
   - Connecté : ChatClient entier — modèles du routeur (/api/router/models), modes
     Auto / Site-App / Image / Vidéo / Film avec icônes, pièces jointes, Web,
     prompts « / », artefacts — via /api/router/chat (débité en jetons).
   - Sans compte : le même endroit répond en essai — 3 questions gratuites via
     /api/apex/answer — puis propose l'inscription pour les modes complets. */
export function SimpleChat() {
  const { me, loaded } = useSession();

  if (!loaded) {
    return (
      <div className="zcs-simple">
        <p className="zcs-note-line" style={{ paddingTop: 80 }}>Chargement du chat…</p>
      </div>
    );
  }

  if (me) {
    return (
      <div className="rt zcs-light">
        <DarijaOnboarding />
        <ChatClient />
        <SiteMenu />
        <LiveButton />
        <LogoutButton />
      </div>
    );
  }

  return <TrialChat />;
}

/* L'essai sans compte : 3 questions, le vrai routeur, aucune mode lourd. */
function TrialChat() {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [spent, setSpent] = useState(false);
  const history = useRef<{ role: "user" | "assistant"; content: string }[]>([]);

  useEffect(() => {
    const onQuick = (e: Event) => setText((e as CustomEvent<string>).detail ?? "");
    window.addEventListener("luxora:quick-prompt", onQuick);
    return () => window.removeEventListener("luxora:quick-prompt", onQuick);
  }, []);

  async function send(overrideText?: string) {
    const question = (overrideText ?? text).trim();
    if (!question || busy) return;
    setText("");
    setBusy(true);
    history.current = [...history.current, { role: "user" as const, content: question }].slice(-8);
    setTurns((prev) => [...prev, { role: "user" as const, content: question }, { role: "assistant", content: "Zin répond…", pending: true }]);
    const patch = (content: string) =>
      setTurns((prev) => prev.map((t) => (t.pending ? { role: "assistant" as const, content } : t)));
    try {
      const res = await fetch("/api/apex/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; needTool?: boolean; error?: string };
      if (res.status === 429) {
        patch(data.error ?? "Les 3 questions gratuites sont finies. Créez un compte gratuit pour continuer.");
        setSpent(true);
        return;
      }
      if (!res.ok) {
        patch(data.error ?? `Ça n'a pas marché (${res.status}). Réessayez.`);
        return;
      }
      if (data.needTool) {
        patch("Cette demande a besoin des outils (site, image, recherche…) — ils sont dans le chat complet, après connexion.");
        setSpent(true);
        return;
      }
      const answer = (data.text ?? "").trim();
      if (!answer) {
        patch("Réponse vide — réessayez.");
        return;
      }
      history.current = [...history.current, { role: "assistant" as const, content: answer }].slice(-8);
      patch(answer);
    } catch {
      patch("Pas de réponse du serveur — vérifiez la connexion et réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="zcs-simple">
      <DarijaOnboarding />
      <header className="zcs-hero">
        <h1 className="zcs-title"><span className="zcs-star" aria-hidden>✺</span> Une conversation au clair de lune ?</h1>

        <form className="zcs-bar" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <button type="button" className="zcs-plus" aria-label="Ajouter">+</button>
          <input
            placeholder="Tapez / pour les Skills ou parlez au micro 🎙️"
            aria-label="Écrivez votre question"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <ChatMic
            guest
            disabled={busy}
            className="zcs-ico zcs-mic"
            onText={(spoken) => setText((prev) => (prev.trim() ? `${prev.trimEnd()} ${spoken}` : spoken))}
            onSend={(spoken) => void send(text.trim() ? `${text.trimEnd()} ${spoken}` : spoken)}
          />
          <span className="zcs-meta"><b>Sonnet 5.5</b> Moyen</span>
          <button type="submit" className="zcs-send" disabled={busy || !text.trim()} aria-label="Envoyer">↑</button>
        </form>

        <p className="zcs-note-line">
          Essai : 3 questions gratuites. Les modèles complets, Site/App, Image, Vidéo et Film arrivent avec un{" "}
          <Link href="/signup">compte gratuit</Link> · <Link href="/login">Se connecter</Link>
        </p>
        {spent && (
          <p className="zcs-note-line"><Link href="/signup">Créer un compte gratuit →</Link> pour les modèles, le Site/App, l&apos;Image et la Vidéo.</p>
        )}

        <div style={{ maxWidth: 680, margin: "12px auto 0" }}>
          <AiTransparencyBar
            channel="trial-chat"
            contextLabel="Chat Zin (Essai)"
            turns={turns.filter((t) => !t.pending)}
            compact
          />
        </div>

        {turns.length > 0 && (
          <div className="zcs-thread" aria-live="polite">
            {turns.map((t, i) => (
              <div key={i} className={t.role === "user" ? "zcs-msg zcs-msg--me" : "zcs-msg zcs-msg--zin"}>
                <b>{t.role === "user" ? "Vous" : "Zin"}</b>
                <p>{t.content}</p>
              </div>
            ))}
          </div>
        )}
      </header>
      <AgentMenu />
      <ChatAgentHub onSendChatPrompt={(p) => void send(p)} />
      <SiteMenu />
    </div>
  );
}
