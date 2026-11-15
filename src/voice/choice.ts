/* Which voice, chosen by the person — a short list, not thirty names.
 *
 * The face can speak with twenty Gemini voices, and that is too many to judge by name: "Algieba"
 * and "Algenib" mean nothing until you hear them. So this file holds a small list, the sentence
 * each one says when you try it, and the marks of what actually worked on this device.
 *
 * Everything here is plain data + localStorage: no network, no key, and it works before the first
 * question is asked. The samples are cached in memory for the life of the page, because the free
 * voice allows only a few calls a minute — hearing the same voice twice must not spend one.
 */

import { VOICES, type SpeechLanguage } from "./language";

export type VoiceChoice = { id: string; name: string; hint: string };

/** The list the person picks from. `auto` follows the language of the answer. */
export const VOICE_CHOICES: VoiceChoice[] = [
  { id: "auto", name: "Auto", hint: "kol logha b sawtha — l-a7san ila ma 3reftich" },
  { id: "Algenib", name: "Algenib", hint: "ghami9 w m7abbek — l-wajah dyal Zin" },
  { id: "Charon", name: "Charon", hint: "3ami9 hadi, byan f l-hedra" },
  { id: "Orus", name: "Orus", hint: "qwi, wadeh, sari3" },
  { id: "Algieba", name: "Algieba", hint: "n3em, hady, ma kayt3ebch l-oudn" },
  { id: "Fenrir", name: "Fenrir", hint: "7masi, fih l-7ayat" },
  { id: "Puck", name: "Puck", hint: "khfif, mferre7" },
];

/** The three the person is most likely to want to compare, with a sentence in each. */
export const SAMPLE_LANGS = ["darija", "english", "french"] as const;
export type SampleLang = (typeof SAMPLE_LANGS)[number];

export const SAMPLES: Record<SampleLang, string> = {
  /* Latin letters on purpose: this goes through the same converter a real answer goes through,
     so the person hears exactly what the face will do with their words. */
  darija: "Salam, ana Zin. Hada howa sawti. Wach 3jbek?",
  english: "Hello, this is Zin. This is my voice. Do you like it?",
  french: "Bonjour, c'est Zin. Voici ma voix. Elle vous plaît ?",
};

export const SAMPLE_LANG_LABEL: Record<SampleLang, string> = {
  darija: "darija",
  english: "english",
  french: "français",
};

const CHOICE_KEY = "zin_voice_choice";
const MARKS_KEY = "zin_voice_marks";

/* ── what a choice actually means ───────────────────────────────────────────
   Three kinds, because they fail in different ways:
     auto          → the language decides (Gemini), the browser reads if the quota is gone
     gemini:Name   → that exact Gemini voice, then the browser reads if it refuses
     device:<uri>  → a voice already inside the phone/laptop: no network, no quota, never 429
   The device list exists because the free Gemini voice allows only a few calls a day: without it
   the person cannot hear the names they are choosing between. */

export type ParsedChoice =
  | { kind: "auto" }
  | { kind: "gemini"; voice: string }
  | { kind: "device"; uri: string };

export function parseChoice(id: string): ParsedChoice {
  if (id.startsWith("gemini:")) return { kind: "gemini", voice: id.slice(7) };
  if (id.startsWith("device:")) return { kind: "device", uri: id.slice(7) };
  if (VOICE_CHOICES.some((choice) => choice.id === id && choice.id !== "auto")) return { kind: "gemini", voice: id };
  return { kind: "auto" };
}

export const choiceId = (parsed: ParsedChoice): string =>
  parsed.kind === "auto" ? "auto" : parsed.kind === "gemini" ? `gemini:${parsed.voice}` : `device:${parsed.uri}`;

/** The name to print on the button. */
export function choiceLabel(id: string): string {
  const parsed = parseChoice(id);
  if (parsed.kind === "auto") return "auto";
  if (parsed.kind === "gemini") return parsed.voice;
  return parsed.uri.replace(/^.*?([^/]+)$/, "$1").slice(0, 18);
}

/** The id the person chose, or "auto". */
export function readVoiceChoice(): string {
  try {
    const saved = localStorage.getItem(CHOICE_KEY) || "auto";
    return saved === "auto" || saved.includes(":") || VOICE_CHOICES.some((choice) => choice.id === saved)
      ? saved
      : `gemini:${saved}`;
  } catch {
    return "auto";
  }
}

export function saveVoiceChoice(id: string): void {
  try {
    localStorage.setItem(CHOICE_KEY, id);
  } catch {
    /* private mode: the choice lives for this page only */
  }
}

/** The Gemini voice a language gets when the person did not choose one. */
export function autoVoice(lang: SampleLang | SpeechLanguage): string {
  return (VOICES[lang] ?? VOICES.darija).gemini;
}

export type VoiceMark = { ok: boolean; ms: number; at: number; note?: string };

const markKey = (voice: string, lang: string) => `${voice}|${lang}`;

/** What happened the last time this voice was tried, per language. Kept on the device, so the
    person can close the tab and come back to "this one worked, that one spent the quota". */
export function readMarks(): Record<string, VoiceMark> {
  try {
    const raw = JSON.parse(localStorage.getItem(MARKS_KEY) || "{}") as Record<string, VoiceMark>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function markVoice(voice: string, lang: string, mark: VoiceMark): void {
  try {
    const all = readMarks();
    all[markKey(voice, lang)] = mark;
    localStorage.setItem(MARKS_KEY, JSON.stringify(all));
  } catch {
    /* nothing to remember */
  }
}

export function markFor(marks: Record<string, VoiceMark>, voice: string, lang: string): VoiceMark | undefined {
  return marks[markKey(voice, lang)];
}
