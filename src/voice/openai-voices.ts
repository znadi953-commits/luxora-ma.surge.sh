/* OpenAI's voices as data — no key, no fetch, so a client component may import this.
 *
 * `gpt-4o-mini-tts` (and its older sibling `tts-1-hd`) are the only two things needed here: one
 * voice id and a language. The list below is deliberately short — it is the voices that were
 * actually played on the key the owner handed over, not the eleven names the API accepts.
 *
 * These voices are rung 1: below ElevenLabs for English/French/Spanish (that plan is a studio, this
 * is a strong second), and never used for Darija, where a native Moroccan voice is right and this
 * one is only *correct*. Anything else would be a lie about how a Moroccan sentence sounds.
 */

import type { SpeechLanguage } from "./language";

export type OpenAIVoice = {
  /** the API's own id */
  id: string;
  /** the name a person reads */
  label: string;
  /** Darija, one line */
  note: string;
  gender: "f" | "m";
};

/** Four, not eleven: young woman, warm woman, man, and the neutral one. */
export const OPENAI_VOICES: OpenAIVoice[] = [
  { id: "coral", label: "Coral", note: "sawt shab, dafi — l-voice dyal Jmara", gender: "f" },
  { id: "shimmer", label: "Shimmer", note: "sawt nqi, hadi", gender: "f" },
  { id: "verse", label: "Verse", note: "sawt rjal, hadi", gender: "m" },
  { id: "sage", label: "Sage", note: "sawt 3adi, bla ziyada", gender: "f" },
];

export const OPENAI_DEFAULT: Partial<Record<SpeechLanguage, string>> = {
  english: "coral",
  french: "shimmer",
  spanish: "coral",
};

/** The languages OpenAI's voices are on the ladder for (any of them can still be asked for by name). */
export const OPENAI_LANGS: SpeechLanguage[] = ["english", "french", "spanish"];

/** The voice Zin uses when the copilot preset asks for OpenAI by name. */
export const OPENAI_ZIN_VOICE = "coral";

/** `gpt-4o-mini-tts` steers tone in words; `tts-1-hd` is the plainer older model. */
export const OPENAI_TTS_MODEL = "gpt-4o-mini-tts";
export const OPENAI_TTS_FALLBACK_MODEL = "tts-1-hd";
