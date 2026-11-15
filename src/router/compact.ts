/* Compaction without a model call: the context card.
 *
 * A variational autoencoder, in one sentence from the general explainer: an encoder squeezes the
 * input into a much smaller latent representation that keeps only what matters, and the decoder can
 * rebuild from it. A long conversation has the same problem — 40 turns of "ok" around three decisions,
 * and a hard character cap in front of us.
 *
 * The cheap version of that idea costs no model and no key: write the latent by hand.
 *
 *   KEEP     the system prompt (never touched), the last two turns in full — the question and the
 *            answer it is following on from — and any line that carries a decision, a number, a path,
 *            a URL or a tool result.
 *   CONDENSE every other turn to one short line: who said it, the first words, and whether it held
 *            a number or a link.
 *   NEVER    invent. A turn that is dropped is dropped; nothing here summarises meaning, so nothing
 *            here can summarise wrongly.
 *
 * This is tier 1.5 of the compaction ladder: better than trimming the oldest turns (which loses the
 * decision and keeps the pleasantries), and honest about being less than a summariser.
 */

import type { ChatMessage } from "./engine";

/** A line worth keeping whole: it decides something, names a place, or carries a number. */
const MATTERS = [
  /\b\d{2,}\b/,
  /(?:https?:\/\/|www\.)\S+/i,
  /\b[\w.-]+\/[\w./-]+/,                       // a path or a file
  /\b(?:decided|decision|chosen|rules?|must|never|always|instead)\b/i,
  /\b(?:قرار|قانون|خاص|ممنوع|دائماً|أبداً|بلا)\b/,
  /\b(?:qarar|khass|mamnou3|dima|abadan)\b/i,
  /\bTOOL RESULT\b/,
];

export type Compacted = {
  messages: ChatMessage[];
  /** turns folded into the card */
  condensed: number;
  /** characters before and after, for the run log and the tests */
  before: number;
  after: number;
};

function matters(message: ChatMessage): boolean {
  if (message.role === "system") return true;
  if (message.images?.length) return true;
  const text = message.content ?? "";
  return MATTERS.some((pattern) => pattern.test(text));
}

function oneLine(message: ChatMessage, limit = 140): string {
  const text = (message.content ?? "").replace(/\s+/g, " ").trim();
  const mark = message.role === "user" ? "person asked" : "agent did";
  return `· ${mark}: ${text.length > limit ? `${text.slice(0, limit)}…` : text}`;
}

/**
 * Fold the middle of a conversation into a card, keeping the ends.
 *
 * `budget` is a character budget for the whole list. Below it nothing is touched — compaction that
 * fires on a four-turn chat is how a good context gets worse.
 */
export function compactHistory(messages: ChatMessage[], budget = 26_000): Compacted {
  const before = messages.reduce((sum, message) => sum + (message.content?.length ?? 0), 0);
  if (before <= budget || messages.length < 6) {
    return { messages, condensed: 0, before, after: before };
  }

  const system = messages.filter((message) => message.role === "system");
  const turns = messages.filter((message) => message.role !== "system");
  const tailCount = Math.min(4, turns.length);
  const head = turns.slice(0, Math.max(0, turns.length - tailCount));
  const tail = turns.slice(turns.length - tailCount);

  const kept = head.filter(matters);
  const dropped = head.filter((message) => !matters(message));

  const card: ChatMessage | null = dropped.length
    ? {
        role: "user",
        content: `(EARLIER IN THIS CONVERSATION — ${dropped.length} turn(s) folded so the work fits; nothing here is a summary of what was decided, only what was said)\n${dropped
          .slice(-8)
          .map((message) => oneLine(message))
          .join("\n")}`,
      }
    : null;

  const out = [...system, ...(card ? [card] : []), ...kept, ...tail];
  const after = out.reduce((sum, message) => sum + (message.content?.length ?? 0), 0);
  return { messages: out, condensed: dropped.length, before, after };
}

/** The line the run shows when history was folded. */
export function compactNote(result: Compacted): string {
  if (!result.condensed) return "";
  return `history folded: ${result.condensed} turn(s), ${Math.round(result.before / 1000)}k → ${Math.round(result.after / 1000)}k chars`;
}
