/* What the voice is handed, versus what the screen shows.
 *
 * The bug this file exists for, in one line: the agent writes a good answer in Markdown Darija
 * ("### 1. L-ma3loumat …", "**Smyt l-restaurant**", "`build_website`") and the Edge path handed that
 * string to a Moroccan voice unchanged. So the engine read the hash marks, read "smyt" as
 * s-m-y-t, read "build_website" as an English word in the middle of an Arabic sentence, and the
 * person heard a machine mispronouncing their own language. That is the "mni kay9ra natija, ma bhal
 * kay9raha" complaint, and it was never a model problem — it was a missing step.
 *
 * Two steps, both deterministic, both free:
 *
 *   1  markdownToSpeech() — the page's formatting is for the eyes: headings, bold, bullets, tables,
 *      code fences, links, separators. Read aloud, all of it is noise. Each construct is turned into
 *      what a person would actually say: a pause, a number, the link's own text.
 *
 *   2  arabizi() (src/voice/language.ts) — Latin Darija → Arabic letters, dictionary first, so the
 *      Moroccan voice pronounces words instead of spelling them.
 *
 * Nothing here guesses meaning, and nothing here is a model call: the same input always gives the
 * same spoken string, which is why it can be tested and why /api/voice/say can report it back.
 */

import type { Register } from "@/agent/register";
import { arabizi, detectSpeechLanguage, type SpeechLanguage } from "./language";
import { KEEP_LATIN } from "./lexicon";

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu;

/** Markdown → the same answer, said out loud. */
export function markdownToSpeech(input: string): string {
  let text = (input ?? "").replace(/\r\n?/g, "\n");

  /* a fenced block is code: nobody wants a voice reading a function body, so it becomes a pause */
  text = text.replace(/```[a-zA-Z0-9_-]*\n[\s\S]*?```/g, " ، ");
  text = text.replace(/~~~[\s\S]*?~~~/g, " ، ");

  /* tables: the header row and the separator row are structure, the cells are words */
  text = text
    .split("\n")
    .filter((line) => !/^\s*\|?[\s:|-]{4,}\|?\s*$/.test(line))
    .map((line) => (line.includes("|") ? line.replace(/\s*\|\s*/g, " ، ").replace(/^،\s*|،\s*$/g, "") : line))
    .join("\n");

  /* links keep their words; the address itself is never spoken */
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(/https?:\/\/\S+/g, " link ");
  text = text.replace(/\bwww\.\S+/g, " link ");

  /* headings become a sentence with a pause after it */
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, "");
  /* separators, quotes, checkboxes */
  text = text.replace(/^[ \t]*([-*_=]\s*){3,}$/gm, " ، ");
  text = text.replace(/^[ \t]*>[ \t]?/gm, "");
  text = text.replace(/^([ \t]*)[-*+•][ \t]+/gm, "$1 ، ");
  text = text.replace(/\[[ xX]\][ \t]*/g, "");

  /* inline code holds a NAME (`build_website`, `security_audit`). It is taken out first, because the
     emphasis pass below would read the underscores of an identifier as italics and turn
     "build_website" into "buildwebsite" — which is then transliterated into an Arabic word that does
     not exist. It comes back after the emphasis pass, untouched. */
  const kept: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_whole, inner: string) => {
    kept.push(inner);
    return `\u0000${kept.length - 1}\u0000`;
  });
  /* bold, italics, strikethrough — an underscore inside a word is not emphasis */
  text = text.replace(/(\*\*|__)(.*?)\1/g, "$2").replace(/(\*|(?<![\p{L}\p{N}])_)(?=\S)(.*?)(?<=\S)\1(?![\p{L}\p{N}])/gu, "$2");
  text = text.replace(/~~(.*?)~~/g, "$1");
  text = text.replace(/\u0000(\d+)\u0000/g, (_whole, index: string) => kept[Number(index)] ?? "");

  /* a model sometimes leaves its own English gloss in brackets — "( what we need)", "(hours)".
     Read aloud it is an English phrase dropped into an Arabic sentence, so it goes: the answer keeps
     its own words. A bracket with Arabic or a real name inside is left alone. */
  text = text.replace(/\(([^)]{0,48})\)/g, (whole, inner: string) =>
    /[\u0600-\u06FF0-9]/.test(inner) || !/^[\sA-Za-z,.'’\-]+$/.test(inner) ? whole : " ، ");

  /* symbols that a voice either skips or reads as their name */
  text = text.replace(/[→←⇒⇐↑↓≈≤≥±×]/g, " ");
  text = text.replace(/&[a-z]+;/gi, " ");
  text = text.replace(EMOJI, "");
  /* "2-6" is a range, "e-mail" is a word */
  text = text.replace(/(\d)\s*[-–—]\s*(\d)/g, "$1 حتى $2");
  text = text.replace(/[«»"“”]/g, " ");

  /* a bullet list said aloud is one sentence per item, so the newlines become pauses */
  text = text.replace(/\n{2,}/g, " ، ").replace(/\n/g, " ، ");
  /* tidy: no stacks of commas, no comma before a full stop, one space */
  text = text
    .replace(/\s*،(\s*،)+/g, " ، ")
    .replace(/،\s*([.!؟?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^\s*،\s*/, "")
    .replace(/\s*،\s*$/, "");
  return text.trim();
}

export type SpokenText = {
  /** exactly what the engine will read */
  spoken: string;
  /** what was removed, for the page and the tests */
  markdown: boolean;
  /** Latin Darija was rewritten in Arabic letters */
  transliterated: boolean;
  lang: SpeechLanguage;
};

/** The whole pipeline: Markdown out, Arabic letters in, for the languages that need it.
 *
 *  `register` decides the alphabet, and it is the person's choice, not a guess:
 *   • fusha  — the answer is already العربية الفصحى in Arabic script. Nothing is transliterated: a
 *              Latin word inside it (SEO, dashboard) is a term the studio chose to keep Latin, and
 *              rewriting it into Arabic letters would produce a word nobody says.
 *   • darija — Latin Darija becomes Arabic letters, dictionary first (the T124 fix).
 */
export function forSpeech(input: string, asked?: SpeechLanguage | null, register: Register = "darija"): SpokenText {
  const plain = markdownToSpeech(input);
  if (!plain) return { spoken: "", markdown: true, transliterated: false, lang: asked ?? "darija" };

  const lang = asked ?? detectSpeechLanguage(plain);
  if (register === "fusha") {
    /* the MSA voice is chosen by the route; here the only job is: keep the alphabet as written */
    return { spoken: plain, markdown: plain !== input.trim(), transliterated: false, lang: "arabic" };
  }
  /* an Arabic-script sentence is already in the right alphabet; nothing to rewrite */
  const hasLatinWords = /[a-z]{2,}/i.test(plain.replace(/[A-Z]{2,}/g, ""));
  const needsArabic = (lang === "darija" || lang === "arabic") && hasLatinWords;
  if (!needsArabic) {
    return { spoken: plain, markdown: plain !== input.trim(), transliterated: false, lang };
  }

  const converted = arabizi(plain);
  /* letters the dictionary did not need to touch are left in Latin on purpose (KEEP_LATIN), so
     compare on Arabic letters rather than on the whole string */
  const arabic = (value: string) => [...value].filter((ch) => /[\u0600-\u06FF]/.test(ch)).length;
  const transliterated = arabic(converted) > arabic(plain) + 4;
  return { spoken: converted, markdown: plain !== input.trim(), transliterated, lang };
}

/** For the page: did this sentence end up as something a Moroccan voice can actually say? */
export function speaksArabic(text: string): boolean {
  return [...text].filter((ch) => /[\u0600-\u06FF]/.test(ch)).length > [...text].filter((ch) => /[a-z]/i.test(ch)).length;
}

export const LATIN_KEPT = KEEP_LATIN;
