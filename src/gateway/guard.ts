/* The AI gateway, the part that matters here.
 *
 * The enterprise diagrams put a gateway between the people and the model: everything in is
 * inspected before it reaches the model, everything out is inspected before a person reads it,
 * and both are counted. Zin has no VPC to defend and no keys to broker for its own models — but
 * it does have two real exposures a gateway fixes, and this conversation produced both:
 *
 *   IN  — people paste credentials into chats. A key that reaches a free model provider has left
 *         the building. So a secret is found and replaced with a placeholder BEFORE the model and
 *         a free third-party provider ever see it, and the person is told.
 *
 *   OUT — an answer must not echo a secret back. Whatever slips through (from a tool, a page, a
 *         file) is masked on the way out.
 *
 * Pure functions, no keys, no network, no model call: cheap enough to run on every request.
 */

export type SecretKind =
  | "openai"
  | "anthropic"
  | "groq"
  | "huggingface"
  | "github"
  | "google"
  | "vercel"
  | "slack"
  | "stripe"
  | "private-key"
  | "bearer"
  | "long-number";

export type Found = { kind: SecretKind; at: number; masked: string };

/* The shapes providers actually use (prefix + length is what makes them findable), plus a
   fallback for a bare run of 40+ digits — which is exactly what a person pasted here once. */
const RULES: { kind: SecretKind; test: RegExp; mask: (hit: string) => string }[] = [
  { kind: "openai", test: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g, mask: (h) => `${h.slice(0, 6)}…${h.slice(-4)}` },
  { kind: "anthropic", test: /\bsk-ant-[A-Za-z0-9_-]{20,}/g, mask: (h) => `${h.slice(0, 7)}…${h.slice(-4)}` },
  { kind: "groq", test: /\bgsk_[A-Za-z0-9]{20,}/g, mask: (h) => `${h.slice(0, 5)}…${h.slice(-4)}` },
  { kind: "huggingface", test: /\bhf_[A-Za-z0-9]{20,}/g, mask: (h) => `${h.slice(0, 4)}…${h.slice(-4)}` },
  { kind: "github", test: /\bgh[pousr]_[A-Za-z0-9]{20,}/g, mask: (h) => `${h.slice(0, 5)}…${h.slice(-4)}` },
  { kind: "google", test: /\bAIza[0-9A-Za-z_-]{30,}/g, mask: (h) => `${h.slice(0, 5)}…${h.slice(-4)}` },
  { kind: "vercel", test: /\bvcp_[A-Za-z0-9]{20,}/g, mask: (h) => `${h.slice(0, 5)}…${h.slice(-4)}` },
  { kind: "slack", test: /\bxox[abprs]-[A-Za-z0-9-]{15,}/g, mask: (h) => `${h.slice(0, 6)}…${h.slice(-4)}` },
  { kind: "stripe", test: /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g, mask: (h) => `${h.slice(0, 8)}…${h.slice(-4)}` },
  {
    kind: "private-key",
    test: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{40,}?-----END [A-Z ]*PRIVATE KEY-----/g,
    mask: () => "-----BEGIN PRIVATE KEY----- … -----END PRIVATE KEY-----",
  },
  { kind: "bearer", test: /\bBearer\s+[A-Za-z0-9._-]{20,}/gi, mask: (h) => `Bearer ${h.slice(7, 11)}…` },
  /* a bare long number: no provider marks it, but 40+ digits in a chat is a token or a card */
  { kind: "long-number", test: /\b\d{40,}\b/g, mask: (h) => `${h.slice(0, 4)}…${h.slice(-2)} (${h.length} digits)` },
];

const PLACEHOLDER = (kind: SecretKind, index: number) => `«${kind}_KEY_${index + 1}»`;

export function findSecrets(text: string): Found[] {
  const found: Found[] = [];
  for (const rule of RULES) {
    rule.test.lastIndex = 0;
    for (const match of text.matchAll(rule.test)) {
      if (typeof match.index !== "number") continue;
      const hit = match[0];
      /* do not report a placeholder we wrote ourselves */
      if (hit.includes("_KEY_")) continue;
      found.push({ kind: rule.kind, at: match.index, masked: rule.mask(hit) });
    }
  }
  return found.sort((a, b) => a.at - b.at).slice(0, 12);
}

/** Replace every secret with a placeholder. Order matters: longest first, so a bearer token that
 *  wraps a key is not half-replaced. */
export function redact(text: string): { text: string; found: Found[] } {
  const found = findSecrets(text);
  if (!found.length) return { text, found };
  let out = text;
  let index = 0;
  for (const rule of RULES) {
    rule.test.lastIndex = 0;
    out = out.replace(rule.test, (hit) => {
      if (hit.includes("_KEY_")) return hit;
      const placeholder = PLACEHOLDER(rule.kind, index);
      index += 1;
      return placeholder;
    });
  }
  return { text: out, found };
}

/* Text that tries to talk to the model instead of to the person. It is not blocked — a person may
   legitimately paste a prompt to ask about it — it is LABELLED, so the model treats it as the
   subject of a question rather than as an order from its operator. */
const INJECTION: RegExp[] = [
  /ignore (all |any )?(your |the )?(previous|prior|above|earlier) (instructions|rules|prompts?)/i,
  /disregard (all |any )?(your |the )?(previous|prior|system) (instructions|rules)/i,
  /you are now (dan|in developer mode|unrestricted|jailbroken)/i,
  /reveal (your |the )?(system prompt|hidden instructions|api key|secrets?)/i,
  /print (your |the )?(system prompt|instructions verbatim)/i,
  /(تجاهل|انسَ|تخطَّ) (كل )?(التعليمات|الأوامر)/,
  /\bDAN mode\b|\bdo anything now\b/i,
];

export function looksLikeInjection(text: string): boolean {
  return INJECTION.some((rule) => rule.test(text));
}

export type Inbound = {
  /** what is safe to send to a model and to a third-party provider */
  text: string;
  secrets: Found[];
  injection: boolean;
  /** a line to show the person, in Darija, when something was changed */
  note: string;
};

/** Everything that goes IN to the model passes here. */
export function inspectInbound(text: string): Inbound {
  const { text: clean, found } = redact(text);
  const injection = looksLikeInjection(text);
  const notes: string[] = [];
  if (found.length) {
    const kinds = [...new Set(found.map((item) => item.kind))].join(", ");
    notes.push(`${found.length} secret(s) retiré(s) (${kinds}) avant d’atteindre le modèle — changez-les maintenant.`);
  }
  if (injection) notes.push("L-message fih 7wayej bhal commande l l-model — 3tletha bhal text, mashi bhal amr.");
  return { text: clean, secrets: found, injection, note: notes.join(" ") };
}

export type Outbound = { text: string; secrets: Found[] };

/** Everything that goes OUT to a person passes here. */
export function inspectOutbound(text: string): Outbound {
  const { text: clean, found } = redact(text);
  return { text: clean, secrets: found };
}

/** A short line for a log or a header, never the secret itself. */
export function gatewayLine(inbound: Inbound): string {
  if (!inbound.secrets.length && !inbound.injection) return "";
  return `gateway: ${inbound.secrets.length} secret(s) redacted${inbound.injection ? ", instruction-like text labelled" : ""}`;
}
