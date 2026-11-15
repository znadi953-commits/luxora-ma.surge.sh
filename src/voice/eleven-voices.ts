/* The ElevenLabs voices as data — no key, no fetch, no server import.
 *
 * Split out of src/voice/eleven.ts so the panel that lets a person pick a voice can list them
 * without pulling a credential into the browser bundle.
 *
 * The list is short on purpose: a free plan may only play the default voices, and these six were each
 * played on this key before they were written down. The library voices answer `paid_plan_required`
 * and are not offered — offering a voice that always fails is not a menu, it is a lie.
 */

import type { SpeechLanguage } from "./language";

export type ElevenVoice = {
  id: string;
  label: string;
  /** Darija, one line */
  note: string;
  gender: "f" | "m";
  /** the languages it is offered for first */
  langs: SpeechLanguage[];
};

/** Six voices, each one played on this key before it was written here. The library voices (Rachel,
 *  Domi, Elli, Josh, Gigi…) answer `paid_plan_required` on a free plan and are not offered. */
export const ELEVEN_VOICES: ElevenVoice[] = [
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah", note: "ingliziya hadia, wadeh — l-7wayej li kaytsme3ou", gender: "f", langs: ["english", "french", "spanish"] },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam", note: "inglizi ghirq, b7al l-documentaire", gender: "m", langs: ["english", "french", "spanish"] },
  { id: "cgSgspJ2msm6clMCkdW9", label: "Jessica", note: "ingliziya chaba, 7ayawiya — l-promo", gender: "f", langs: ["english", "french", "spanish"] },
  { id: "bIHbv24MWmeRgasZH58o", label: "Will", note: "inglizi chab, radio", gender: "m", langs: ["english", "french", "spanish"] },
  { id: "VR6AewLTigWG4xSOukaG", label: "Arnold", note: "sawt 9wi, b7al l-film", gender: "m", langs: ["english"] },
  { id: "pqHfZKP75CvOlQylNhV4", label: "Bill", note: "sawt dyal l-kbar, hder b chwiya", gender: "m", langs: ["english"] },
];

export const ELEVEN_DEFAULT: Partial<Record<SpeechLanguage, string>> = {
  english: "EXAVITQu4vr4xnSDxMaL",
  french: "EXAVITQu4vr4xnSDxMaL",
  spanish: "EXAVITQu4vr4xnSDxMaL",
};

/** The models this key can actually ask for. Multilingual first: it is the one that reads Arabic,
 *  French and Spanish without an English accent on the vowels. */
export const ELEVEN_MODEL_LANG: Partial<Record<SpeechLanguage, string>> = {
  english: "eleven_turbo_v2_5",
  french: "eleven_multilingual_v2",
  spanish: "eleven_multilingual_v2",
  arabic: "eleven_multilingual_v2",
  darija: "eleven_multilingual_v2",
};

