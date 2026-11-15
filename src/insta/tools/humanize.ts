import slop from "../data/slop.json";
import { END, NUMBER_SOURCE, START, clamp, count, escapeRegex, mean, pstdev, pyRegex } from "./text";

/* humanize + detect — strip the machine fingerprint out of a draft and score
   how machine-written it still looks. Port of humanize.py and detect.py
   (instagram-agent-skill, MIT) with the same slop.json lexicon:

     1. INVISIBLE   characters a keyboard never types (zero-width, BOM, tags,
                    hard spaces) — deleted or turned into plain spaces. The
                    joiner inside emoji like 👨‍👩‍👧 is kept.
     2. TYPOGRAPHIC em dash → comma, curly quotes → straight, … → ...
     3. LEXICAL     the slop words ("delve", "leverage", "game-changer"…) →
                    plain words.
   Structural tells (rule of three, "it's not just X, it's Y") are reported,
   never rewritten: that needs judgement. The detector is five local checks
   modelled on what public AI detectors measure; it is not GPTZero. */

type Lexicon = {
  invisible: Array<{ cp: string; name: string; action: "delete" | "space" }>;
  typographic: Array<{ from: string; name: string; to: string }>;
  words: Array<{ find: string; replace: string; family: string }>;
  phrases: Array<{ find: string; replace: string; family: string }>;
  structures: Array<{ id: string; regex: string; name: string; fix: string }>;
};
const LEX = slop as Lexicon;

export type HumanizeHit = { name: string; count: number; detail: string };
export type StructureFlag = { name: string; count: number; fix: string };
export type HumanizeReport = {
  text: string;
  invisible: HumanizeHit[];
  typographic: HumanizeHit[];
  lexical: HumanizeHit[];
  structures: StructureFlag[];
  removed: number;
};

const URL_RE = /https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+/g;
const SENT_RE = /[^.!?؟\n]+[.!?؟]*/g;
const PICTO = /[\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}]/u;

function codepoint(spec: string): [number, number] {
  const [a, b] = spec.split("-");
  const start = parseInt(a!.slice(2), 16);
  return [start, b ? parseInt(b.slice(2), 16) : start];
}

const STRUCTURES = LEX.structures.flatMap((entry) => {
  try {
    return [{ ...entry, re: pyRegex(entry.regex, "g") }];
  } catch {
    return [];
  }
});

const LEXICAL = [...LEX.phrases, ...LEX.words]
  .sort((a, b) => b.find.length - a.find.length)
  .map((entry) => ({
    ...entry,
    re: new RegExp(`${START}${escapeRegex(entry.find).replace(/ /g, "\\s+")}${END}`, "giu"),
  }));

function passInvisible(input: string): [string, HumanizeHit[]] {
  let text = input;
  const hits: HumanizeHit[] = [];
  for (const entry of LEX.invisible) {
    const [start, end] = codepoint(entry.cp);
    let n = 0;
    let out = "";
    const chars = [...text];
    chars.forEach((char, index) => {
      const cp = char.codePointAt(0)!;
      if (cp < start || cp > end) {
        out += char;
        return;
      }
      /* a zero-width joiner between two emoji builds one emoji (👨‍👩‍👧): keep it */
      if (cp === 0x200d && PICTO.test(chars[index - 1] ?? "") && PICTO.test(chars[index + 1] ?? "")) {
        out += char;
        return;
      }
      n++;
      out += entry.action === "delete" ? "" : " ";
    });
    if (n) {
      hits.push({ name: `${entry.cp} ${entry.name}`, count: n, detail: entry.action });
      text = out;
    }
  }
  /* any other format character is invisible by definition (emoji joiners kept) */
  let stray = 0;
  const chars = [...text];
  text = chars
    .filter((char, index) => {
      if (!/\p{Cf}/u.test(char)) return true;
      if (char === "\u200d" && PICTO.test(chars[index - 1] ?? "") && PICTO.test(chars[index + 1] ?? "")) return true;
      stray++;
      return false;
    })
    .join("");
  if (stray) hits.push({ name: "other invisible format chars", count: stray, detail: "delete" });
  return [text, hits];
}

function passTypographic(input: string): [string, HumanizeHit[]] {
  let text = input;
  const hits: HumanizeHit[] = [];
  for (const entry of LEX.typographic) {
    const n = text.split(entry.from).length - 1;
    if (!n) continue;
    hits.push({ name: `${entry.from} ${entry.name}`, count: n, detail: entry.to.trim() || "(space)" });
    if (entry.from === "—") text = text.replace(/\s*—\s*/g, ", ");
    else if (entry.from === "–") {
      text = text.replace(/\s*–\s*(?=\d)/g, "-"); // 5–10 -> 5-10
      text = text.replace(/\s+–\s+/g, ", "); // used as an em dash
      text = text.replaceAll("–", "-");
    } else text = text.replaceAll(entry.from, entry.to);
  }
  /* a comma inserted before existing punctuation reads wrong */
  text = text.replace(/,\s*([,.;:!?])/g, "$1").replace(/,\s*\n/g, "\n");
  return [text, hits];
}

function matchCase(source: string, replacement: string): string {
  if (!replacement) return replacement;
  if (source.length > 1 && source === source.toUpperCase() && source !== source.toLowerCase()) return replacement.toUpperCase();
  if (source[0] && source[0] !== source[0].toLowerCase()) return replacement[0]!.toUpperCase() + replacement.slice(1);
  return replacement;
}

function passLexical(input: string): [string, HumanizeHit[]] {
  let text = input;
  const hits: HumanizeHit[] = [];
  for (const entry of LEXICAL) {
    const found = text.match(entry.re);
    if (!found) continue;
    hits.push({ name: entry.find, count: found.length, detail: `${entry.replace || "(deleted)"} [${entry.family}]` });
    text = text.replace(entry.re, (match) => matchCase(match, entry.replace));
  }
  /* clean up after deletions: orphaned punctuation reads worse than the slop */
  text = text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[ \t]*(?:[,.;:]+[ \t]*)+/gm, "")
    .replace(/^[ \t](?=\S)/gm, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*([,.;:!?])/g, "$1")
    .replaceAll("...", "\u0000ELL\u0000")
    .replace(/\.\s*\.+/g, ".")
    .replace(/([!?])\s*\./g, "$1")
    .replaceAll("\u0000ELL\u0000", "...")
    .replace(/^[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/,\s*(also|so|still|basically|in the end)\s*,\s*/g, (_, word: string) => `. ${word[0]!.toUpperCase()}${word.slice(1)}, `);
  return [text, hits];
}

function restoreCapitals(original: string, text: string): string {
  /* only for writers who capitalise their sentences: lower case can be a style */
  const starts = [...original.matchAll(/(?:^|[.!?]\s+|\n)\s*([A-Za-z])/g)].map((match) => match[1]!);
  if (!starts.length || starts.filter((char) => char === char.toUpperCase()).length * 2 < starts.length) return text;
  return text.replace(/(?:^|(?<=[.!?] )|(?<=[.!?]\n)|(?<=\n))\s*([a-z])/g, (match: string, letter: string) => match.slice(0, -1) + letter.toUpperCase());
}

export function scanStructures(text: string): StructureFlag[] {
  const flags: StructureFlag[] = [];
  for (const entry of STRUCTURES) {
    entry.re.lastIndex = 0;
    const found = text.match(entry.re);
    if (found?.length) flags.push({ name: entry.name, count: found.length, fix: entry.fix });
  }
  const lengths = (text.match(SENT_RE) ?? []).map((s) => s.trim().split(/\s+/).length).filter((n) => n > 2);
  if (lengths.length >= 4) {
    const m = mean(lengths);
    const cv = m ? pstdev(lengths) / m : 0;
    if (cv < 0.35)
      flags.push({
        name: `Uniform sentence length (variation ${cv.toFixed(2)})`,
        count: lengths.length,
        fix: "Break one sentence in half. Let another run long. Machines write even.",
      });
  }
  return flags;
}

export function humanize(raw: string): HumanizeReport {
  const urls: string[] = [];
  let text = raw.replace(URL_RE, (url) => `\u0000URL${urls.push(url) - 1}\u0000`);
  const [a, invisible] = passInvisible(text);
  const [b, typographic] = passTypographic(a);
  const [c, lexical] = passLexical(b);
  text = restoreCapitals(raw, c);
  text = text.replace(/\u0000URL(\d+)\u0000/g, (_, index: string) => urls[Number(index)] ?? "");
  const removed = [...invisible, ...typographic, ...lexical].reduce((sum, hit) => sum + hit.count, 0);
  return { text: text.trim(), invisible, typographic, lexical, structures: scanStructures(text), removed };
}

/* ── detect ─────────────────────────────────────────────────────────── */

export const DETECT_CHECKS = ["BURSTINESS", "SPECIFICITY", "SLOP DENSITY", "FINGERPRINT", "VOICE"] as const;
export type DetectCheck = (typeof DETECT_CHECKS)[number];
export type DetectReport = {
  checks: Record<DetectCheck, { score: number; detail: string }>;
  weakest: DetectCheck;
  humanScore: number;
  verdict: "PASS" | "REVIEW" | "FLAGGED";
};

const DETECT_WORD = /[\p{L}\p{M}'’]+/gu;
const CONTRACTIONS = /\b\w+'(?:s|t|re|ve|ll|d|m)\b/gi;
const ELISIONS = /(?<![\p{L}])(?:j|c|l|d|m|t|s|n|qu)['’]\p{L}+/giu;
const PRONOUNS = new RegExp(
  `${START}(?:i|me|my|mine|we|us|our|you|your|je|moi|mon|ma|mes|nous|notre|nos|tu|toi|ton|ta|tes|vous|votre|vos|ana|nta|nti|ntoma|7na|dyali|dyalk|dyalek|dyalna|dyalkom|liya|lik|lina|likom)${END}`,
  "giu",
);
const PROPER = /(?<![.!?]\s)(?<!^)(?<![\p{L}\p{N}_])\p{Lu}\p{Ll}{2,}(?![\p{L}\p{N}_])/gmu;
const ENGLISH = /\b(?:the|and|is|are|you|your|it|this|that|of|to|with|for)\b/gi;

function scale(value: number, human: number, machine: number): number {
  if (human === machine) return 50;
  return clamp(((value - machine) / (human - machine)) * 100);
}

function sentences(text: string): string[] {
  return (text.match(SENT_RE) ?? []).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2);
}

export function detect(text: string): DetectReport {
  const all = text.match(DETECT_WORD) ?? [];
  const per100 = all.length ? 100 / all.length : 0;
  const english = all.length > 0 && (text.match(ENGLISH)?.length ?? 0) / all.length > 0.06;
  const results = {} as Record<DetectCheck, [number, string]>;

  const lengths = sentences(text).map((s) => s.split(/\s+/).length);
  if (lengths.length < 4) results.BURSTINESS = [50, "too short to judge"];
  else {
    const m = mean(lengths);
    const cv = m ? pstdev(lengths) / m : 0;
    results.BURSTINESS = [scale(cv, 0.7, 0.22), `variation ${cv.toFixed(2)} across ${lengths.length} sentences (want 0.55+)`];
  }

  if (all.length < 25) results.SPECIFICITY = [50, "too short to judge"];
  else {
    const hits = count(NUMBER_SOURCE, text).length + new Set(text.match(PROPER) ?? []).size;
    const density = hits * per100;
    results.SPECIFICITY = [scale(density, 6, 0.5), `${hits} concrete markers, ${density.toFixed(1)} per 100 words (want 4+)`];
  }

  if (!all.length) results["SLOP DENSITY"] = [50, "empty"];
  else {
    let hits = 0;
    const found: string[] = [];
    for (const entry of LEXICAL) {
      const n = text.match(entry.re)?.length ?? 0;
      if (n) {
        hits += n;
        found.push(entry.find);
      }
    }
    const density = (hits * 100) / all.length;
    found.sort();
    results["SLOP DENSITY"] = [
      scale(density, 0, 4),
      `${hits} stock terms, ${density.toFixed(1)} per 100 words` + (found.length ? ` (${found.slice(0, 4).join(", ")}${found.length > 4 ? ", ..." : ""})` : ""),
    ];
  }

  {
    const invisible = [...text].filter((char) => /\p{Cf}/u.test(char)).length;
    const em = text.split("—").length - 1;
    const curly = [...text].filter((char) => "‘’“”".includes(char)).length;
    const ellipsis = text.split("…").length - 1;
    const nbsp = [...text].filter((char) => "\u00a0\u202f\u2009".includes(char)).length;
    const total = invisible * 4 + em * 2 + curly + ellipsis + nbsp;
    const per1k = (total * 1000) / Math.max([...text].length, 1);
    results.FINGERPRINT = [scale(per1k, 0, 12), `${invisible} invisible, ${em} em dash, ${curly} curly quote, ${ellipsis} ellipsis, ${nbsp} hard space`];
  }

  if (all.length < 25) results.VOICE = [50, "too short to judge"];
  else {
    const contractions = ((text.match(CONTRACTIONS)?.length ?? 0) + (english ? 0 : text.match(ELISIONS)?.length ?? 0)) * per100;
    const person = (text.match(PRONOUNS)?.length ?? 0) * per100;
    let tells = 0;
    const names: string[] = [];
    for (const entry of STRUCTURES) {
      entry.re.lastIndex = 0;
      const n = text.match(entry.re)?.length ?? 0;
      if (n) {
        tells += n;
        names.push(entry.id);
      }
    }
    const bullets = [...text.matchAll(/^\s*[-*•]\s+(.+)$/gm)].map((match) => match[1]!.split(/\s+/).length);
    const uniform = bullets.length >= 3 && pstdev(bullets) < 1.6;
    /* contractions are an English (and French) habit: Darija gets a neutral mark */
    const contractionScore = english || contractions > 0 ? scale(contractions, 3, 0) : 70;
    let score = contractionScore * 0.35 + scale(person, 8, 1) * 0.35 + clamp(100 - tells * 22) * 0.3;
    if (uniform) {
      score -= 12;
      names.push("uniform-bullets");
    }
    results.VOICE = [
      clamp(score),
      `${contractions.toFixed(1)} contractions, ${person.toFixed(1)} personal pronouns per 100 words, ${tells} structural tell(s)` +
        (names.length ? ` [${names.slice(0, 4).join(", ")}]` : ""),
    ];
  }

  const scores = DETECT_CHECKS.map((check) => results[check][0]);
  /* the weakest check drags the verdict: a detector only needs one signal */
  const overall = mean(scores) * 0.6 + Math.min(...scores) * 0.4;
  const verdict = overall >= 70 && Math.min(...scores) >= 55 ? "PASS" : overall >= 50 ? "REVIEW" : "FLAGGED";
  const weakest = DETECT_CHECKS.reduce((low, check) => (results[check][0] < results[low][0] ? check : low), DETECT_CHECKS[0]);
  return {
    checks: Object.fromEntries(DETECT_CHECKS.map((check) => [check, { score: Math.round(results[check][0] * 10) / 10, detail: results[check][1] }])) as DetectReport["checks"],
    weakest,
    humanScore: Math.round(overall * 10) / 10,
    verdict,
  };
}
