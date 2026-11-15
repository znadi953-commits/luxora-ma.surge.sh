/* Which language is this, and what does it sound like?
 *
 * Two problems the face had, both about the voice:
 *
 *  1. A person who talks to it in English or French was answered in Darija. Now the answer follows
 *     the person, so the voice has to follow too.
 *  2. Darija written in Latin letters (3andi, bghit, wach) is read badly by every speech engine:
 *     they read the letters, not the words. The engines that do Darija well want ARABIC letters.
 *     Translating with a model costs ~13 s (measured), so this file converts arabizi with a table
 *     in a few milliseconds — approximate, but it pronounces Arabic instead of spelling "three-
 *     andi".
 *
 * No network, no key, no model: it runs inside the request.
 */

import { KEEP_LATIN, isDarijaWord, lexiconWord } from "./lexicon";

export type SpeechLanguage = "darija" | "arabic" | "english" | "french" | "spanish" | "other";

const DARIJA_MARKERS =
  /\b(3andi|3ndi|3ndek|bghit|bghiti|wach|wakha|wa5a|daba|daba|bach|kayn|kayen|mzyan|mzyana|chwiya|chouf|chuf|dyal|dial|had|hadi|hada|hakka|haka|safi|walo|walou|3la|m3a|bhal|b7al|n9der|n9dr|khass|khassni|ila|wla|rah|rani|kifach|kifash|3lach|3lash|machi|mashi|bzaf|bezzaf|zwina|zwin|nta|nti|ana|7it|hit|gher|ghir|dert|darna|kaynch|makaynch|wayli|yalah|sahbi|khoya)\b/i;
const ARABIZI_LETTERS = /(^|[\s"'«(])(3[a-z]|7[a-z]|9[a-z]|[a-z]5[a-z])/i;

const FRENCH = /\b(je|tu|il|elle|nous|vous|ils|les|des|une|est|pas|pour|avec|mais|bonjour|salut|merci|oui|non|qu'est|donc|alors|aussi|très|bien|mon|ton|son|notre|votre|dans|sur|cette|ceci|cela|peut|veux|faire|quoi|comment|pourquoi)\b/gi;
const ENGLISH = /\b(the|you|your|and|for|with|that|this|what|how|why|can|could|would|should|please|thanks|thank|hello|hi|need|want|make|give|tell|show|let|lets|is|are|do|does|did|not|have|has|from|about)\b/gi;
const SPANISH = /\b(el|la|los|las|que|por|para|con|una|pero|hola|gracias|como|cuando|donde|muy|bien|quiero|hacer|puedes)\b/gi;
const ARABIC = /[\u0600-\u06FF]/;

const count = (text: string, rule: RegExp): number => (text.match(rule) ?? []).length;

/** The language of a piece of writing, for choosing a voice. */
export function detectSpeechLanguage(text: string): SpeechLanguage {
  const body = text.trim();
  if (!body) return "darija";
  const letters = [...body].filter((ch) => /[a-z\u0600-\u06FF]/i.test(ch));
  if (!letters.length) return "other";
  const arabicShare = letters.filter((ch) => ARABIC.test(ch)).length / letters.length;
  /* Arabic letters, but not the book language: the site writes Darija, and the Moroccan voice is
     the right one either way */
  if (arabicShare > 0.35) return "darija";

  const latin = body.toLowerCase();
  const fr = count(latin, FRENCH);
  const en = count(latin, ENGLISH);
  const es = count(latin, SPANISH);
  const darija = count(latin, DARIJA_MARKERS) * 3 + (ARABIZI_LETTERS.test(latin) ? 2 : 0);
  if (darija >= 2 && darija >= Math.max(fr, en)) return "darija";
  if (fr > en && fr > es) return "french";
  if (es > en && es > fr) return "spanish";
  if (en > 0) return "english";
  if (fr > 0) return "french";
  return darija >= 1 ? "darija" : "english";
}

/* ── arabizi → Arabic letters ────────────────────────────────────────────────
   A table, not a translation. Word order and meaning are untouched; only the alphabet changes,
   which is exactly what the speech engine needs. */

const DIGRAPHS: [string, string][] = [
  ["ch", "ش"],
  ["kh", "خ"],
  ["gh", "غ"],
  ["sh", "ش"],
  ["ou", "و"],
  ["th", "ت"],
  ["dj", "ج"],
  ["ph", "ف"],
  ["ss", "س"],
  ["tt", "ت"],
];

const SINGLES: Record<string, string> = {
  a: "ا",
  b: "ب",
  c: "ك",
  d: "د",
  e: "ي",
  f: "ف",
  g: "ݣ",
  h: "ه",
  i: "ي",
  j: "ج",
  k: "ك",
  l: "ل",
  m: "م",
  n: "ن",
  o: "و",
  p: "ب",
  q: "ق",
  r: "ر",
  s: "س",
  t: "ت",
  u: "و",
  v: "ف",
  w: "و",
  x: "كس",
  y: "ي",
  z: "ز",
  /* the digits Darija uses as letters */
  "2": "ء",
  "3": "ع",
  "4": "غ",
  "5": "خ",
  "7": "ح",
  "8": "غ",
  "9": "ق",
  "0": "و",
};

const KEEP_AS_IS = /^[A-Z]{2,}$|^\d+([.,:/-]\d+)*$|^[\p{Emoji}]+$/u;

function wordToArabic(word: string): string {
  if (!/[a-z0-9]/i.test(word)) return word;
  /* names, acronyms and numbers stay: "API", "54", "2026" */
  if (KEEP_AS_IS.test(word)) return word;
  const lower = word.toLowerCase();
  let out = "";
  for (let index = 0; index < lower.length; ) {
    const pair = lower.slice(index, index + 2);
    const digraph = DIGRAPHS.find(([latin]) => latin === pair);
    if (digraph) {
      out += digraph[1];
      index += 2;
      continue;
    }
    const single = SINGLES[lower[index]!];
    out += single ?? lower[index];
    index += 1;
  }
  /* a word that starts on a short i- or a- (i7tirafi, asmina) is spelled with a hamza-alif in
     Arabic; without it the voice reads "yihtirafi", which is not a word */
  if (out.length > 3 && /^[iy]/.test(out) && /[ب-ي]/.test(out[1] ?? "")) out = `إ${out.slice(1)}`;
  if (out.length > 3 && /^ا/.test(out) && /[ب-ي]/.test(out[1] ?? "")) out = `ا${out.slice(1)}`;

  /* no alif is added in front: Arabic words start on any consonant (سلام، بغيت، كتاب), and the
     prefix turned "bghit" into "abghit", which is not what the person said */
  /* a drop of vowel repair on words the table did not know: "salam" → "سلام", "ktab" → "كتاب" is
     out of reach of a table, so only the doubled forms the table itself produces are collapsed */
  return out.replace(/([اأإآيو])\1+/g, "$1").replace(/اا+/g, "ا");
}

/** Darija in Latin letters → Arabic letters, so a speech engine pronounces it as Arabic.
 *
 *  Three passes, in order of quality:
 *   1. the word is in the dictionary → its real spelling (عندي، بغيت، دابا);
 *   2. it is not Darija at all (an English or technical word) → left as it is, because a speech
 *      engine reads "server" correctly in Latin and as noise in Arabic letters;
 *   3. anything else that looks Darija → the letter table, as a fallback. */
export function arabizi(text: string): string {
  return text
    .split(/(\s+)/)
    .map((chunk) => {
      if (/^\s+$/.test(chunk) || !chunk) return chunk;
      const known = lexiconWord(chunk);
      const lead = chunk.match(/^[^\p{L}\p{N}]*/u)?.[0] ?? "";
      const tail = chunk.match(/[^\p{L}\p{N}]*$/u)?.[0] ?? "";
      if (known) return `${lead}${known}${tail}`;
      /* "l-code", "b-tools": the l/b is the article, the rest is the word — and the article is
         written onto the word, the way Arabic writes it (ل + وجه = لوجه), not as "ل-واجه" */
      /* a verb prefix written with a hyphen — "n-sawb", "t-khdem", "y-koun", "m-chi" — is the same
         thing as the prefix glued on: Darija writes نساوب, تخدم, يكون. Without this, "n-sawb" came out
         "ن-ساوب", which the voice reads as three pieces. */
      const prefix = /^([^\p{L}\p{N}]*)([wntykbmWNTYKBM])-([\p{L}\p{N}_-]+)([^\p{L}\p{N}]*)$/u.exec(chunk);
      if (prefix) {
        const letter = { w: "و", n: "ن", t: "ت", y: "ي", k: "ك", b: "ب", m: "م" }[prefix[2]!.toLowerCase()]!;
        const rest = prefix[3]!;
        const known = lexiconWord(rest);
        if (known) return `${prefix[1]}${letter}${known}${prefix[4]}`;
        if (KEEP_LATIN.has(rest.toLowerCase())) return chunk;
        if (/[a-z]/i.test(rest)) return `${prefix[1]}${letter}${wordToArabic(rest)}${prefix[4]}`;
      }
      const hyphen = /^([^\p{L}\p{N}]*)([lbLB])-([\p{L}\p{N}_-]+)([^\p{L}\p{N}]*)$/u.exec(chunk);
      if (hyphen) {
        /* "L-ma3loumat" and "l-ma3loumat" are the same word: the article is compared lowercased,
           otherwise every capitalised bullet ("**L-3ounwan**") fell through to the letter table and
           came out as "ل-عونوان" */
        const article = hyphen[2]!.toLowerCase() === "l" ? "ل" : "ب";
        const rest = hyphen[3]!;
        const known = lexiconWord(rest);
        if (known) return `${hyphen[1]}${article}${known}${hyphen[4]}`;
        if (KEEP_LATIN.has(rest.toLowerCase())) return chunk;
        return `${hyphen[1]}${article}${wordToArabic(rest)}${hyphen[4]}`;
      }
      if (!isDarijaWord(chunk)) return chunk;
      const core = chunk.slice(lead.length, chunk.length - tail.length);
      return `${lead}${wordToArabic(core)}${tail}`;
    })
    .join("");
}

/** Only transliterate when it is actually Darija: an English sentence with a "3" in it is not. */
export function arabiziIfDarija(text: string): { text: string; changed: boolean } {
  if (ARABIC.test(text) && !/[a-z]{3,}/i.test(text)) return { text, changed: false };
  const language = detectSpeechLanguage(text);
  if (language !== "darija") return { text, changed: false };
  const converted = arabizi(text);
  const arabicAfter = [...converted].filter((ch) => ARABIC.test(ch)).length;
  const arabicBefore = [...text].filter((ch) => ARABIC.test(ch)).length;
  return { text: converted, changed: arabicAfter > arabicBefore + 5 };
}

/* ── the voices ─────────────────────────────────────────────────────────────
   Gemini's voices read any language (the language comes from the text). These are the picks, not
   a rule: a deep male voice for Darija and Arabic, and the closest thing for the rest. */

export type VoicePick = { gemini: string; browser: string[]; pitch: number; label: string };

export const VOICES: Record<SpeechLanguage, VoicePick> = {
  /* Algenib is the gravelly low one — the hood in the picture */
  darija: { gemini: "Algenib", browser: ["ar-MA", "ar-SA", "ar-EG", "ar"], pitch: 0.6, label: "darija · Moroccan, low" },
  arabic: { gemini: "Algenib", browser: ["ar-MA", "ar-SA", "ar-EG", "ar"], pitch: 0.6, label: "arabic · low" },
  /* Charon: deep and level — the closest to the same character in English */
  english: { gemini: "Charon", browser: ["en-GB", "en-US", "en-AU", "en"], pitch: 0.72, label: "english · deep" },
  french: { gemini: "Algieba", browser: ["fr-FR", "fr-CA", "fr"], pitch: 0.72, label: "french · deep" },
  spanish: { gemini: "Orus", browser: ["es-ES", "es-MX", "es"], pitch: 0.74, label: "spanish · deep" },
  other: { gemini: "Algenib", browser: ["en-GB", "en-US", "en"], pitch: 0.66, label: "other · low" },
};

export function voiceFor(text: string, asked?: string): VoicePick & { language: SpeechLanguage } {
  const language =
    asked && asked in VOICES ? (asked as SpeechLanguage) : detectSpeechLanguage(text);
  return { ...VOICES[language], language };
}
