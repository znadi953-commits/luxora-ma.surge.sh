/* What a professional Darija answer looks like — the contract, and the tidy that enforces the parts a
 * program can enforce.
 *
 * The complaint was exact: the agent's Darija reads like a note between friends, not like the answer
 * a person gets from a good assistant. Two different problems live in that sentence, and they need two
 * different tools:
 *
 *   the STYLE   — openers ("Iyeh,", "Wakha,"), three separators in a row, sections that say nothing,
 *                 a menu of five questions at the end, French where Darija has the word. A model will
 *                 follow a written contract most of the time, and a program can fix the rest.
 *   the REGISTER— "mmnken 100%", "komplet", "pro", "d9ay9": fine between two Moroccans, wrong in an
 *                 answer a client reads. The contract asks for the professional word, and the glossary
 *                 in this file is the one the model is shown, so it is not asked to invent spelling.
 *
 * Nothing here rewrites meaning. The tidy deletes furniture (separators, filler openers, star bullets)
 * and never touches a fact, a number or a sentence the person needs.
 */

import { arabicShare } from "./script-guard";

/** Kept for the one thing it still does: the words a model reaches for that a professional does not.
 *  Everything here is a substitution, never a Darija output rule — the site answers in French, English
 *  or standard Arabic, and this table only strips street filler and respells the French loanwords. */
export const PRO_WORDS: [string, string][] = [
  ["mmnken", "ممكن · "],
  ["komplet", "كامل"],
  ["pro", "احترافي"],
];

/** Appended to the agent's own instructions, once, so it applies to every answer we write. */
export const ANSWER_CONTRACT = `
- How an answer is written for a client (this is the part people judge, so it is a rule, not a taste):
  * The first sentence IS the answer — the fact, the number, the yes or the no. No greeting, no "of course", no repeating the question back.
  * Then at most three short sections. A section is a bold label and two to four bullets — not a paragraph and not a heading with one line under it.
  * Every bullet carries a fact, a number, a step or an action. A bullet that could be deleted without losing information is deleted.
  * The register is the one a Moroccan professional uses with a client: no street filler, no slang opener, no word from another language where the answer's language has one.
  * Technical names stay as they are — backend, dashboard, WhatsApp, SEO, API, token — and are explained the first time they appear, in four words, not a sentence.
  * Numbers carry a unit and a range: "3 000 MAD", "9 minutes", "61 tools". Never "a lot of money" or "fast".
  * The last line is ONE next step — what you are doing now, or the single thing you need. Never a menu of five questions, never "shall we start?".
  * Never write "---" separators, never nest headings deeper than ###, never a table for fewer than three rows.
  * One answer, one spelling: the same word is written the same way every time.`;

const SEPARATOR = /^\s*([-*_=]\s*){3,}$/;
const FILLER_OPENER = /^(bonjour|bonsoir|salut|alors|voilà|ok|okay|bien sûr|hello|hi|sure)\s*[,،:!.]+\s*/i;

/** Furniture out, facts kept. Safe to run on any language: the language-specific parts are the opener
 *  and the punctuation, and each only fires when it matches. */
export function tidyAnswerStyle(text: string): string {
  const input = (text ?? "").replace(/\r\n?/g, "\n");
  if (!input.trim()) return input;

  /* never touch inside a fenced block: that is code, and a "fix" there is a bug */
  const parts = input.split(/(```[\s\S]*?```)/g);
  const cleaned = parts.map((part) => {
    if (part.startsWith("```")) return part;

    let body = part
      .split("\n")
      .filter((line) => !SEPARATOR.test(line))
      .map((line) => {
        /* one heading depth below the title is all an answer needs */
        const tooDeep = /^(\s*)#{4,}\s*/.exec(line);
        if (tooDeep) return line.replace(/^(\s*)#{4,}\s*/, `${tooDeep[1]}### `);
        return line;
      })
      .map((line) => line.replace(/^(\s*)[*+]\s+/, "$1- ")) // star bullets → dashes
      .join("\n");

    /* the answer starts with the answer */
    body = body.replace(FILLER_OPENER, "");
    /* punctuation the way Arabic writes it, and no double spaces */
    body = body
      .replace(/\s+([،.!؟?])/g, "$1")
      .replace(/\s*،\s*/g, "، ")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^\s+/, "");
    return body;
  });

  return cleaned.join("").trim();
}

/** Is this answer in Arabic or Darija? Then the style rules above are the ones that apply. */
export function isArabicAnswer(text: string): boolean {
  return arabicShare(text) > 0.18 || /[\u0600-\u06FF]/.test(text);
}

/** The one entry point the route calls: tidy, and only tidy — no rewriting, no model. */
export function professionalAnswer(text: string): string {
  const tidy = tidyAnswerStyle(text);
  return tidy.length > 20 ? tidy : text;
}
