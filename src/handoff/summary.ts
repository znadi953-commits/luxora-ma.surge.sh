/* src/handoff/summary.ts
 * Construction déterministe du résumé de conversation pour relais conseiller humain
 * sur WhatsApp (standards Gartner / Bouygues Telecom & conformité UE AI Act Art. 50 + Loi 09-08 CNDP).
 * Contrainte stricte : aucun numéro privé codé en dur.
 */

export type HandoffLang = "fr" | "ar" | "en";

export type HandoffTurn = {
  role: string;
  content: string;
};

export interface HandoffSummaryInput {
  channel: "chat" | "trial-chat" | "receptionniste" | "lead-catcher";
  contextLabel: string;
  turns: HandoffTurn[];
  metadata?: Record<string, string | undefined>;
  urgent?: boolean;
  clientContact?: string;
  clientNote?: string;
  lang?: HandoffLang;
}

/**
 * Normalise un numéro WhatsApp saisi par le commerce (ex. 0612345678 -> 212612345678,
 * +33 6 12... -> 33612...). Retourne "" si vide ou invalide.
 */
export function normalizeWhatsAppDigits(raw?: string | null): string {
  if (!raw) return "";
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  // Format local marocain 06XXXXXXXX / 07XXXXXXXX / 05XXXXXXXX -> 212...
  if (/^0[567]\d{8}$/.test(digits)) {
    digits = `212${digits.slice(1)}`;
  }
  digits = digits.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : "";
}

function cleanTurnText(raw: string, maxLen = 220): string {
  const compact = raw
    .replace(/```[\s\S]*?```/g, "[code]")
    .replace(/\s+/g, " ")
    .trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildWhatsAppHandoffSummary(input: HandoffSummaryInput): string {
  const lang: HandoffLang = input.lang ?? "fr";
  const lines: string[] = [];

  if (lang === "ar") {
    lines.push(
      input.urgent
        ? `🚨 *تصعيد عاجل لمستشار بشري — ${input.contextLabel}*`
        : `🤝 *تحويل المحادثة لمستشار بشري — ${input.contextLabel}*`
    );
  } else if (lang === "en") {
    lines.push(
      input.urgent
        ? `🚨 *URGENT HUMAN ESCALATION — ${input.contextLabel}*`
        : `🤝 *Human Advisor Handoff — ${input.contextLabel}*`
    );
  } else {
    lines.push(
      input.urgent
        ? `🚨 *ESCALADE CONSEILLER HUMAIN — ${input.contextLabel}*`
        : `🤝 *Relais Conseiller Humain — ${input.contextLabel}*`
    );
  }

  // Champs structurés extraits (score, service, créneau, budget, secteur…)
  const metaEntries = Object.entries(input.metadata ?? {}).filter(
    (entry): entry is [string, string] => Boolean(entry[1] && entry[1].trim() && entry[1] !== "—")
  );
  if (metaEntries.length > 0 || input.clientContact?.trim() || input.clientNote?.trim()) {
    lines.push("");
    lines.push(lang === "ar" ? "📋 *ملف الطلب :*" : lang === "en" ? "📋 *Context & Dossier:*" : "📋 *Dossier transmis :*");
    for (const [k, v] of metaEntries) {
      lines.push(`• ${k} : ${v.trim()}`);
    }
    if (input.clientContact?.trim()) {
      const label = lang === "ar" ? "رقم / تواصل الزبون" : lang === "en" ? "Client contact" : "Contact client";
      lines.push(`• ${label} : ${input.clientContact.trim()}`);
    }
    if (input.clientNote?.trim()) {
      const label = lang === "ar" ? "ملاحظة إضافية" : lang === "en" ? "Note" : "Précision";
      lines.push(`• ${label} : ${input.clientNote.trim()}`);
    }
  }

  // Derniers échanges utiles (pour éviter toute répétition au client)
  const validTurns = input.turns
    .filter((t) => (t.role === "user" || t.role === "assistant") && t.content && t.content.trim() && t.content !== "…")
    .slice(-6);

  if (validTurns.length > 0) {
    lines.push("");
    lines.push(
      lang === "ar"
        ? "💬 *ملخص المحادثة (بلا ما يعاود الزبون من الأول) :*"
        : lang === "en"
          ? "💬 *Conversation Summary (no need to repeat):*"
          : "💬 *Résumé des échanges (zéro répétition client) :*"
    );
    for (const t of validTurns) {
      const who =
        t.role === "user"
          ? lang === "ar"
            ? "👤 الزبون"
            : "👤 Client"
          : lang === "ar"
            ? "🤖 الوكيل"
            : "🤖 IA";
      lines.push(`${who} : ${cleanTurnText(t.content, 200)}`);
    }
  } else {
    lines.push("");
    lines.push(
      lang === "ar"
        ? "💬 السلام عليكم، بغيت نتواصل مباشرة مع مستشار بشري بخصوص طلبي."
        : lang === "en"
          ? "💬 Hello, I would like to speak directly with a human advisor."
          : "💬 Bonjour, je souhaite échanger directement avec un conseiller humain."
    );
  }

  const full = lines.join("\n");
  return full.length <= 1750 ? full : `${full.slice(0, 1745).trimEnd()}…`;
}

export function buildWhatsAppUrl(summary: string, rawPhone?: string | null): string {
  const envPhone =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_WHATSAPP_HANDOFF : undefined;
  const digits = normalizeWhatsAppDigits(rawPhone) || normalizeWhatsAppDigits(envPhone);
  const encoded = encodeURIComponent(summary);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
