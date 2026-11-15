/* Shared helpers for the Instagram checks (ported from the MIT-licensed
   instagram-agent-skill by Jake Schincariol — see ../NOTICE.md). The
   originals read English; these also understand French and Moroccan Darija
   written in Latin letters, where Darija's 3/7/9 are letters, not numbers. */

export function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}

export function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

/** Population standard deviation (Python's statistics.pstdev). */
export function pstdev(values: number[]): number {
  if (!values.length) return 0;
  const m = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - m) ** 2)));
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const WORD_RE = /[\p{L}\p{M}\p{N}$%'’-]+/gu;

/** Spoken words: "$18,000" is one word when it is said, so it is one here too. */
export function words(text: string): string[] {
  return text.replace(/(?<=\d),(?=\d)/g, "").match(WORD_RE) ?? [];
}

export function lowerWords(text: string): string[] {
  return words(text).map((word) => word.toLowerCase().replace(/^['’]+|['’]+$/g, ""));
}

/* Letters on both sides, Unicode-aware (JavaScript's \b only knows ASCII). */
const L = "\\p{L}\\p{M}\\p{N}_";
export const START = `(?<![${L}])`;
export const END = `(?![${L}])`;

const UNITS =
  "%|k|m|x|am|pm|h|s|sec|dh|dhs|mad|€|\\$|hrs?|hours?|mins?|minutes?|days?|weeks?|months?|years?|" +
  "ans?|jours?|mois|semaines?|heures?|sa3a|sa3at|dqay[a-z]*|nhar|iyam|ayam|chhar|chhor|snin|3am|drahm|dirhams?|euros?";

/** Figures (money, counts with a unit) — never the 3 of "3afak" or the 7 of "7na". */
export const NUMBER_SOURCE =
  `\\$\\s?[0-9][0-9,]*(?:\\.[0-9]+)?|${START}[0-9٠-٩][0-9٠-٩,.]*(?:\\s?(?:${UNITS}))?${END}`;

/** Capitalised names after the first word (Casablanca, Marjane, Pierre). */
export const PROPER_SOURCE = `(?<!^)${START}\\p{Lu}\\p{Ll}{2,}${END}`;

export function count(source: string, text: string, flags = "gu"): string[] {
  return text.match(new RegExp(source, flags)) ?? [];
}

/** Compiles a regex written for Python: a leading (?i)/(?m)/(?im) becomes flags
    and \UXXXXXXXX escapes become \u{…}. */
export function pyRegex(source: string, extra = ""): RegExp {
  let body = source;
  let flags = extra;
  const inline = /^\(\?([aimsux]+)\)/.exec(body);
  if (inline) {
    body = body.slice(inline[0].length);
    for (const flag of inline[1]!) if ((flag === "i" || flag === "m" || flag === "s") && !flags.includes(flag)) flags += flag;
  }
  body = body.replace(/\\U([0-9A-Fa-f]{8})/g, (_, hex: string) => `\\u{${parseInt(hex, 16).toString(16)}}`);
  if (!flags.includes("u")) flags += "u";
  return new RegExp(body, flags);
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
