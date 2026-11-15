/* The script guard.

   Standing rule of this site: a user who writes Moroccan Darija in Latin letters (3, 7, 9, 2)
   gets Latin letters back — never Arabic script, unless they wrote Arabic themselves. A free model
   gets this wrong now and then: the instruction is in the system prompt, and the answer comes back
   in Arabic script anyway, or with an Arabic word dropped in the middle of a Latin sentence. That
   is not a style preference, it is unreadable to the person who asked, so it is checked in code and
   repaired once instead of being left to chance.

   The check is one-directional: it never fires for a user who wrote Arabic, and a code block is not
   counted against the answer (a command may contain anything; the prose around it may not). */

const ARABIC = /[\u0600-\u06FF]/gu;
const ARABIC_LOOSE = /[\u0600-\u06FF]/g;
const LATIN_WORD = /[a-zA-Z]{2,}/;

/* Even a few Arabic words inside otherwise-Latin Darija make the answer hard to read for this
   audience, so the bar is low — but not zero, and never applied to the code. */
const MAX_ARABIC_SHARE = 0.06;

function stripCode(answer: string): string {
  return answer
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ");
}

export function arabicShare(answer: string): number {
  const prose = stripCode(answer).replace(/\s+/gu, "");
  if (!prose) return 0;
  return (prose.match(ARABIC) ?? []).length / prose.length;
}

/** True when the person wrote Latin-script text and the answer came back (partly) in Arabic script. */
export function scriptDrifted(answer: string, userText: string): boolean {
  if (!answer || !userText) return false;
  if (ARABIC_LOOSE.test(userText)) {
    ARABIC_LOOSE.lastIndex = 0;
    return false;
  }
  ARABIC_LOOSE.lastIndex = 0;
  if (!LATIN_WORD.test(userText)) return false;
  if (stripCode(answer).replace(/\s+/gu, "").length < 40) return false;
  ARABIC.lastIndex = 0;
  return arabicShare(answer) > MAX_ARABIC_SHARE;
}

/* A free model asked to "rewrite" sometimes narrates the rewrite ("We need to rewrite the answer
   in Moroccan Darija…") and then gives the answer. The person wants the answer, not the note. */
const META_OPENERS = [
  /^\s*(we need to|i need to|we must|i will now|let me|okay[,.]?\s*)/i,
  /^\s*(sure|of course|here('s| is)|below is|the following is)\b[^\n]*\n/i,
  /^\s*(rewritten|rewrite|revised|answer)\s*(answer|version|text)?\s*:\s*/i,
];

export function cleanRepair(text: string): string {
  let out = text.trim();
  for (let pass = 0; pass < 3; pass += 1) {
    const before = out;
    for (const pattern of META_OPENERS) out = out.replace(pattern, "");
    /* a sentence that talks about the language rather than about the question */
    out = out
      .split("\n")
      .filter((line, index) => index > 0 || !/\b(latin letters|arabic script|rewrite|darija written)\b/i.test(line))
      .join("\n");
    out = out.trim();
    if (out === before) break;
  }
  return out;
}

export const SCRIPT_REPAIR_PROMPT =
  "Rewrite the answer below in plain Latin letters — French or English, the language the person wrote in — with no Arabic " +
  "script at all and no invented transliteration. Keep every command, code block, " +
  "path, flag and URL exactly as it is, character for character. Keep the same headings and the same warnings, in " +
  "the same order. Start directly with the answer: no preamble, no note about the language, no quotes around the " +
  "result, nothing about the rewrite itself.";

/* The other half of the same failure: a free model answers a Darija question in English. The
   script is right (Latin), the language is wrong, and the person reads a language they did not
   ask in. Detected the same cheap way — the words people actually write — and repaired once. */

const DARIJA = /\b(wach|wakha|kifach|kifash|chkoun|chno|chnou|3lach|bghit|bghiti|dyal|dial|had|hadi|hada|mn|m3a|3la|3ndi|3ndek|n9der|nqder|mzyan|bezzaf|walakin|daba|ghadi|kayn|kayna|sawb|sir|3tini|chof|chno kayn|khass|khassni|bach|li|hna|tamara|flous|taman|mochkil|mochkila|safi|wakha|yallah|zwina|zwin|7aja|chi|haja)\b/gi;
const ENGLISH = /\b(the|this|that|and|you|your|with|will|would|should|can|cannot|is|are|to|of|for|it|here|there|need|needs|use|using|make|makes|first|then|so|but|if|not)\b/gi;

/** Did this person write Moroccan Darija in Latin letters? Used to choose the language of the one
    factual line this site adds itself (never of the model's answer). */
export function writesDarija(text: string): boolean {
  return (text.match(DARIJA) ?? []).length >= 2;
}

export function languageDrifted(answer: string, userText: string): boolean {
  if (!answer || !userText) return false;
  if (/؀-ۿ/u.test(userText)) return false;
  const asked = (userText.match(DARIJA) ?? []).length;
  /* two Darija words is not "Latin text with a name in it": it is a person writing Darija */
  if (asked < 2) return false;
  const prose = stripCode(answer);
  const answered = (prose.match(DARIJA) ?? []).length;
  if (answered >= 2) return false;
  const english = (prose.match(ENGLISH) ?? []).length;
  const words = prose.split(/\s+/).filter(Boolean).length;
  return words > 25 && english / words > 0.12;
}

export const LANGUAGE_REPAIR_PROMPT =
  "Rewrite the answer below in the language the person actually wrote in: French in French, English in English, standard Arabic " +
  "(فصحى) in Arabic script for anything written in Arabic. Never Darija. Keep every command, code block, path, flag, URL and name exactly as it is, character for character, and keep the " +
  "same headings, the same warnings and the same order. Technical terms (Postgres, pull request, sandbox) may stay in English. " +
  "Start directly with the answer: no preamble, no note about the language, nothing about the rewrite itself.";
