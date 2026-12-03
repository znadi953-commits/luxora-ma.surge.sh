"use client";

import type { Assistant } from "@/chat-pro/library";
import type { Conversation } from "@/chat-pro/types";

/* Monthly Recap à la Claude (Anthropic, 24 nov. 2026 : « monthly recaps »
   sortis de beta) — mais calculé ici, sur l'appareil, depuis les conversations
   gardées dans ce navigateur. Rien n'est envoyé nulle part. */

export function MonthlyRecap({
  conversations,
  assistants,
  onClose,
}: {
  conversations: Conversation[];
  assistants: Assistant[];
  onClose: () => void;
}) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthLabel = now.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  const active = conversations
    .map((conversation) => ({
      conversation,
      messages: conversation.messages.filter((message) => (message.createdAt ?? conversation.updatedAt) >= monthStart),
    }))
    .filter((item) => item.messages.length);

  const questions = active.reduce((sum, item) => sum + item.messages.filter((m) => m.role === "user").length, 0);
  const answers = active.reduce((sum, item) => sum + item.messages.filter((m) => m.role === "assistant").length, 0);
  const userWords = active.reduce(
    (sum, item) =>
      sum +
      item.messages
        .filter((m) => m.role === "user")
        .reduce((inner, m) => inner + m.content.trim().split(/\s+/).filter(Boolean).length, 0),
    0,
  );

  const days = new Map<string, number>();
  for (const item of active) {
    for (const message of item.messages) {
      const day = new Date(message.createdAt ?? item.conversation.updatedAt).toLocaleDateString("fr-FR");
      days.set(day, (days.get(day) ?? 0) + 1);
    }
  }
  const bestDay = [...days.entries()].sort((a, b) => b[1] - a[1])[0];

  const byAssistant = new Map<string, number>();
  for (const item of active) {
    const id = item.conversation.assistantId ?? "default";
    byAssistant.set(id, (byAssistant.get(id) ?? 0) + item.messages.length);
  }
  const topAssistantId = [...byAssistant.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const topAssistant = assistants.find((item) => item.id === topAssistantId);

  const byModel = new Map<string, number>();
  for (const item of active) byModel.set(item.conversation.model || "auto", (byModel.get(item.conversation.model || "auto") ?? 0) + 1);
  const topModel = [...byModel.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "auto";

  const cards: { icon: string; value: string; label: string }[] = [
    { icon: "💬", value: String(active.length), label: "Conversations ce mois" },
    { icon: "❓", value: String(questions), label: "Questions posées" },
    { icon: "✨", value: String(answers), label: "Réponses de Zin" },
    { icon: "📅", value: String(days.size), label: "Jours actifs" },
    { icon: "✍️", value: userWords.toLocaleString("fr-FR"), label: "Mots écrits par vous" },
    { icon: "🤖", value: topAssistant ? `${topAssistant.emoji} ${topAssistant.name}` : "Zin", label: "Assistant le plus utilisé" },
    { icon: "🧠", value: topModel === "auto" ? "Auto (routeur)" : topModel.split("/").pop() ?? topModel, label: "Modèle le plus utilisé" },
    { icon: "🔥", value: bestDay ? bestDay[0] : "—", label: bestDay ? `Jour le plus actif (${bestDay[1]} messages)` : "Jour le plus actif" },
  ];

  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="Récap du mois" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="rt-modal-card">
        <div className="rt-modal-head">
          <b>📊 Votre mois avec Zin — {monthLabel}</b>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="rt-modal-body">
          {active.length ? (
            <>
              <div className="zmr-grid">
                {cards.map((card) => (
                  <div key={card.label} className="zmr-card">
                    <span className="zmr-icon" aria-hidden>{card.icon}</span>
                    <b className="zmr-value">{card.value}</b>
                    <span className="zmr-label">{card.label}</span>
                  </div>
                ))}
              </div>
              <p className="rt-faint" style={{ fontSize: 12.5, lineHeight: 1.55, marginBottom: 0 }}>
                Inspiré du <b>Monthly Recap de Claude</b> (Anthropic, novembre 2026) — avec une différence : ici, tout est calculé
                <b> sur votre appareil</b>, depuis les conversations gardées dans ce navigateur. Rien n&apos;est envoyé nulle part.
              </p>
            </>
          ) : (
            <p className="rt-faint" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
              Aucune conversation ce mois-ci pour l&apos;instant — posez votre première question et revenez voir votre récap. 📊
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
