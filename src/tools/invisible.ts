/* Les caractères invisibles — one implementation, two users.
 *
 * The campaign list cleaner repairs them before judging a list (src/campaign/plan.ts), and the public
 * tool at /caracteres shows them to whoever pastes text. Both have to agree, so the table lives here
 * and nothing re-declares it.
 *
 * Why this exists at all: a list copied out of WhatsApp, a PDF, Excel or a phone's dictation carries
 * characters nobody can see — zero-width space, the joiners, a soft hyphen, a byte-order mark, the
 * bidi marks. An address that looks perfect then fails validation, a keyword stops matching, a price
 * stops being a number, and the person is told their own data is wrong. The characters are the
 * problem, not the person.
 *
 * What this file is NOT: a way to hide text from a search engine or from an advertising system. The
 * tool names the characters and removes them; it never helps put them in.
 */

export type InvisibleKind =
  | "zero-width"
  | "joiner"
  | "soft-hyphen"
  | "bom"
  | "bidi"
  | "word-joiner"
  | "full-width"
  | "nbsp";

export type InvisibleChar = {
  kind: InvisibleKind;
  /** U+XXXX */
  code: string;
  /** how many times it appears */
  count: number;
  /** 1-based lines it lands on */
  lines: number[];
};

/** The characters that are actually removed by stripInvisible / the tool's clean button. */
export const STRIPPED: Record<string, InvisibleKind> = {
  "\u00ad": "soft-hyphen",
  "\u180e": "zero-width", // Mongolian vowel separator, behaves as a zero-width space
  "\u200b": "zero-width",
  "\u200c": "joiner",
  "\u200d": "joiner",
  "\u200e": "bidi",
  "\u200f": "bidi",
  "\u202a": "bidi",
  "\u202b": "bidi",
  "\u202c": "bidi",
  "\u202d": "bidi",
  "\u202e": "bidi",
  "\u2060": "word-joiner",
  "\u2061": "word-joiner",
  "\u2062": "word-joiner",
  "\u2063": "word-joiner",
  "\u2064": "word-joiner",
  "\u2066": "bidi",
  "\u2067": "bidi",
  "\u2068": "bidi",
  "\u2069": "bidi",
  "\ufeff": "bom",
};

/** Reported but NOT removed: a non-breaking space is legitimate in French typography, and folding
 *  full-width characters is a repair we only do when the goal is a machine-readable string. */
export const REPORTED_ONLY: { code: string; kind: InvisibleKind }[] = [
  { code: "\u00a0", kind: "nbsp" },
  { code: "\u202f", kind: "nbsp" },
];

const STRIP = /[\u00ad\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

/** What the campaign cleaner and the tool's button both use: remove the invisible characters and fold
 *  full-width forms (ａ＠ｂ.ｃｏｍ) into their ASCII equivalents. */
export function stripInvisible(value: string): string {
  return (value ?? "").replace(STRIP, "").normalize("NFKC");
}

const FULLWIDTH = /[\uff01-\uff5e]/;

/** how many characters stripInvisible would remove — the number the campaign warning prints */
export function countInvisible(value: string): number {
  return ((value ?? "").match(STRIP) ?? []).length;
}

/** Everything the tool reports, in reading order. */
export function scan(value: string): InvisibleChar[] {
  const text = value ?? "";
  const found = new Map<string, InvisibleChar>();
  const lines = text.split(/\r?\n/);

  const add = (code: string, kind: InvisibleKind, line: number) => {
    const entry = found.get(code) ?? { kind, code: `U+${code.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`, count: 0, lines: [] };
    entry.count += 1;
    if (!entry.lines.includes(line)) entry.lines.push(line);
    found.set(code, entry);
  };

  lines.forEach((line, index) => {
    for (const char of line) {
      if (STRIPPED[char]) add(char, STRIPPED[char]!, index + 1);
      else if (FULLWIDTH.test(char)) add(char, "full-width", index + 1);
      else if (REPORTED_ONLY.some((entry) => entry.code === char)) add(char, REPORTED_ONLY.find((entry) => entry.code === char)!.kind, index + 1);
    }
  });

  return [...found.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

export type Report = {
  /** characters that will be removed */
  stripped: number;
  /** characters that only get reported — NBSP, full-width */
  reported: number;
  kinds: InvisibleKind[];
  chars: InvisibleChar[];
  /** true when a normalisation changes the string */
  changed: boolean;
  /** the string after stripInvisible */
  clean: string;
};

export function analyse(value: string): Report {
  const chars = scan(value);
  const clean = stripInvisible(value);
  const stripped = chars.filter((entry) => entry.kind !== "nbsp" && entry.kind !== "full-width").reduce((total, entry) => total + entry.count, 0);
  const reported = chars.filter((entry) => entry.kind === "nbsp" || entry.kind === "full-width").reduce((total, entry) => total + entry.count, 0);
  return {
    stripped,
    reported,
    kinds: [...new Set(chars.map((entry) => entry.kind))],
    chars,
    changed: clean !== (value ?? ""),
    clean,
  };
}
