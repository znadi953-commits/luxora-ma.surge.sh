"use client";

import { useState } from "react";
import Link from "next/link";

import { ChatMic } from "@/voice-ui/chat-mic";
import { AiTransparencyBar, WhatsAppHandoffButton } from "@/handoff/human-handoff";

interface PortalAgent {
  slug: string;
  companyName: string;
  agentName: string;
  emoji: string;
  sector: string;
  welcomeMsg: string;
  whatsappHandoff: string;
  docsCount: number;
  sources: string[];
  connectors: string[];
}

interface Turn {
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  escalate?: boolean;
  pending?: boolean;
}

export function CompanyPortalClient({
  agent,
  origin,
}: {
  agent: PortalAgent;
  origin: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([
    { role: "assistant", content: agent.welcomeMsg },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [watchMode, setWatchMode] = useState(false);
  const [showIntegration, setShowIntegration] = useState(false);

  const lastEscalate = Boolean(turns[turns.length - 1]?.escalate);

  async function send(override?: string) {
    const q = (override ?? input).trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    const history = turns
      .filter((t) => !t.pending)
      .slice(-6)
      .map((t) => ({ role: t.role, content: t.content }));

    setTurns((prev) => [
      ...prev,
      { role: "user", content: q },
      { role: "assistant", content: "…", pending: true },
    ]);

    try {
      const res = await fetch(`/api/company-agents/${agent.slug}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          history,
          device: watchMode ? "watch" : "web",
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        escalate?: boolean;
        citations?: string[];
        error?: string;
      };
      setTurns((prev) =>
        prev.map((t) =>
          t.pending
            ? {
                role: "assistant",
                content: data.answer || data.error || "Réponse indisponible.",
                citations: data.citations,
                escalate: Boolean(data.escalate),
              }
            : t
        )
      );
    } catch {
      setTurns((prev) =>
        prev.map((t) =>
          t.pending
            ? {
                role: "assistant",
                content: "Connexion interrompue — réessayez.",
              }
            : t
        )
      );
    } finally {
      setBusy(false);
    }
  }

  if (watchMode) {
    const lastReply =
      [...turns].reverse().find((t) => t.role === "assistant")?.content ?? agent.welcomeMsg;
    return (
      <div
        style={{
          minHeight: "100dvh",
          background: "#000",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 12,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{
            width: 236,
            minHeight: 276,
            borderRadius: 48,
            border: "2px solid #1e293b",
            background: "radial-gradient(circle at top, #0f172a, #000)",
            padding: "16px 14px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            textAlign: "center",
            boxShadow: "0 0 40px rgba(16,185,129,.18)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11 }}>
            <span style={{ color: "#34d399", fontWeight: 700 }}>
              {agent.emoji} {agent.agentName.slice(0, 14)}
            </span>
            <button
              type="button"
              onClick={() => setWatchMode(false)}
              style={{ border: 0, background: "#1e293b", color: "#cbd5e1", borderRadius: 999, padding: "2px 8px", fontSize: 10, cursor: "pointer" }}
            >
              Écran PC
            </button>
          </div>

          <p
            style={{
              fontSize: 12.5,
              lineHeight: 1.45,
              margin: "10px 0",
              maxHeight: 115,
              overflowY: "auto",
              color: "#f1f5f9",
            }}
          >
            {lastReply}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
            <ChatMic
              guest
              disabled={busy}
              onText={(spoken) => void send(spoken)}
              onSend={(spoken) => void send(spoken)}
            />
            <span style={{ fontSize: 10, color: "#94a3b8" }}>
              {busy ? "Réponse…" : "🎙️ Parlez à la montre"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#0b0f17",
        color: "#f8fafc",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "28px 16px 70px",
      }}
    >
      <div style={{ maxWidth: 780, margin: "0 auto" }}>
        <header
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, color: "#34d399", fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
              ChatAgent · Portail Entreprise Actif
            </div>
            <h1 style={{ margin: "4px 0 2px", fontSize: "clamp(20px, 3vw, 27px)" }}>
              {agent.emoji} {agent.agentName} — <span style={{ color: "#94a3b8" }}>{agent.companyName}</span>
            </h1>
            <div style={{ fontSize: 12, color: "#94a3b8" }}>
              {agent.sector} · 📚 {agent.docsCount} source(s) privée(s) indexée(s)
              {agent.sources.length ? ` (${agent.sources.slice(0, 3).join(", ")})` : ""}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setWatchMode(true)}
              style={{
                border: "1px solid rgba(255,255,255,.16)",
                background: "#1e293b",
                color: "#f8fafc",
                borderRadius: 999,
                padding: "7px 13px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ⌚ Mode Watch
            </button>
            <button
              type="button"
              onClick={() => setShowIntegration((v) => !v)}
              style={{
                border: "1px solid rgba(52,211,153,.4)",
                background: "rgba(16,185,129,.12)",
                color: "#34d399",
                borderRadius: 999,
                padding: "7px 13px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              🔌 Connecter Site / Appareils
            </button>
            <Link
              href="/chat"
              style={{
                border: "1px solid rgba(255,255,255,.14)",
                background: "transparent",
                color: "#cbd5e1",
                borderRadius: 999,
                padding: "7px 13px",
                fontSize: 12,
                textDecoration: "none",
              }}
            >
              ← ChatAgent
            </Link>
          </div>
        </header>

        <AiTransparencyBar
          channel="chat"
          contextLabel={`${agent.companyName} · ${agent.agentName}`}
          turns={turns.filter((t) => !t.pending).map((t) => ({ role: t.role, content: t.content }))}
          metadata={{
            Entreprise: agent.companyName,
            Agent: agent.agentName,
            Secteur: agent.sector,
          }}
          urgent={lastEscalate}
          theme="dark"
          compact
        />

        {showIntegration && (
          <div
            style={{
              marginTop: 12,
              padding: 14,
              borderRadius: 14,
              border: "1px solid rgba(52,211,153,.35)",
              background: "#111827",
              fontSize: 12,
              display: "grid",
              gap: 8,
            }}
          >
            <b style={{ color: "#34d399" }}>🔌 Intégration universelle de {agent.agentName} :</b>
            <div>
              <span style={{ color: "#94a3b8" }}>1. Widget Site Web (Shopify, WordPress, HTML) :</span>
              <pre style={{ margin: "4px 0 0", padding: 8, borderRadius: 8, background: "#030712", overflowX: "auto", color: "#e2e8f0" }}>
{`<script src="${origin}/api/company-agents/${agent.slug}/widget.js" async></script>`}
              </pre>
            </div>
            <div>
              <span style={{ color: "#94a3b8" }}>2. API Universelle (WhatsApp/n8n, Mobile, Smartwatch, IoT ESP32) :</span>
              <pre style={{ margin: "4px 0 0", padding: 8, borderRadius: 8, background: "#030712", overflowX: "auto", color: "#e2e8f0" }}>
{`POST ${origin}/api/company-agents/${agent.slug}/ask
{"question": "Chno homa les tarifs ?", "device": "whatsapp"}`}
              </pre>
            </div>
            <div>
              <a
                href={`/api/chatagent/installer?os=iot-esp32&slug=${agent.slug}`}
                style={{ color: "#34d399", fontWeight: 600 }}
              >
                ⬇ Télécharger le script matériel IoT (ESP32 / Raspberry Pi)
              </a>
            </div>
          </div>
        )}

        <div
          style={{
            marginTop: 14,
            borderRadius: 18,
            border: "1px solid rgba(255,255,255,.1)",
            background: "#111827",
            padding: 16,
            minHeight: 340,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {turns.map((t, idx) => (
            <div
              key={idx}
              style={{
                alignSelf: t.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "85%",
                padding: "10px 14px",
                borderRadius: t.role === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                background: t.role === "user" ? "#10b981" : "#1e293b",
                color: t.role === "user" ? "#052e16" : "#f8fafc",
                fontSize: 14,
                lineHeight: 1.55,
                whiteSpace: "pre-wrap",
              }}
            >
              {t.content}
              {t.citations && t.citations.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 11, color: "#94a3b8" }}>
                  📚 Sources entreprise : {t.citations.join(" · ")}
                </div>
              )}
            </div>
          ))}
        </div>

        {lastEscalate && (
          <WhatsAppHandoffButton
            channel="chat"
            contextLabel={`${agent.companyName} · Escalade`}
            turns={turns.filter((t) => !t.pending).map((t) => ({ role: t.role, content: t.content }))}
            metadata={{ Entreprise: agent.companyName, Agent: agent.agentName }}
            urgent
            theme="dark"
            variant="banner"
          />
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          style={{
            marginTop: 12,
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "#111827",
            border: "1px solid rgba(255,255,255,.14)",
            borderRadius: 999,
            padding: "7px 9px 7px 16px",
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Parlez à ${agent.agentName} (Darija, Arabe, FR, EN)…`}
            disabled={busy}
            style={{
              flex: 1,
              border: 0,
              outline: 0,
              background: "transparent",
              color: "#fff",
              fontSize: 14,
            }}
          />
          <ChatMic
            guest
            disabled={busy}
            onText={(spoken) => setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${spoken}` : spoken))}
            onSend={(spoken) => void send(input.trim() ? `${input.trimEnd()} ${spoken}` : spoken)}
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            style={{
              border: 0,
              borderRadius: 999,
              background: "#10b981",
              color: "#052e16",
              width: 36,
              height: 36,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            ↑
          </button>
        </form>
      </div>
    </div>
  );
}
