/* The Edge voices as data — no socket, no server import.
 *
 * Split out of src/voice/edge.ts on purpose: the panel that lets a person pick a voice is a client
 * component, and a client component must not drag node:tls into the browser bundle. The list, the
 * defaults and the SSML are pure strings; the socket lives next door.
 */

import type { SpeechLanguage } from "./language";

export type EdgeVoice = {
  /** the endpoint's own id, which is what a request has to carry */
  id: string;
  /** the name a person reads */
  label: string;
  /** Darija, one line */
  note: string;
  lang: SpeechLanguage;
  gender: "f" | "m";
  /** the accent, in words */
  accent: string;
};

/** Eight voices, the two Moroccan ones first. A list a person can pick from without reading. */
export const EDGE_VOICES: EdgeVoice[] = [
  /* T126: the owner listened to six voices on the same Darija paragraph and chose Amina. The
     Moroccan pair (Mouna, Jamal) reads written Darija with a Levantine/MSA intonation that a
     Moroccan hears as foreign; the Algerian voice is the closest available to Casablanca, and the
     two Tunisian ones are the other Maghrebi options. All four stay on the list so the choice is
     visible, with Amina first and last in EDGE_DEFAULT so the default and the top of the list agree. */
  { id: "ar-DZ-AminaNeural", label: "Amina", note: "maghribiya (DZ), darija — sawt nqi", lang: "darija", gender: "f", accent: "maghrébin" },
  { id: "ar-DZ-IsmaelNeural", label: "Ismael", note: "maghribi (DZ), darija — sawt rjal", lang: "darija", gender: "m", accent: "maghrébin" },
  { id: "ar-TN-HediNeural", label: "Hedi", note: "maghribi (TN), darija — sawt rjal", lang: "darija", gender: "m", accent: "maghrébin" },
  { id: "ar-TN-ReemNeural", label: "Reem", note: "maghribiya (TN), darija — sawt ntiya", lang: "darija", gender: "f", accent: "maghrébin" },
  { id: "ar-MA-MounaNeural", label: "Mouna", note: "maghribiya — darija, msa accent", lang: "darija", gender: "f", accent: "marocain" },
  { id: "ar-MA-JamalNeural", label: "Jamal", note: "maghribi — darija, msa accent", lang: "darija", gender: "m", accent: "marocain" },
  { id: "ar-EG-SalmaNeural", label: "Salma", note: "masriya, 3arabiya", lang: "arabic", gender: "f", accent: "égyptien" },
  { id: "ar-SA-ZariyahNeural", label: "Zariyah", note: "3arabiya fos7a — sawt ntiya", lang: "arabic", gender: "f", accent: "du Golfe" },
  { id: "ar-SA-HamedNeural", label: "Hamed", note: "3arabiya fos7a — sawt rjal, wadeh", lang: "arabic", gender: "m", accent: "du Golfe" },
  { id: "fr-FR-DeniseNeural", label: "Denise", note: "français, sawt wadeh", lang: "french", gender: "f", accent: "français" },
  { id: "fr-FR-HenriNeural", label: "Henri", note: "français, sawt rjal", lang: "french", gender: "m", accent: "français" },
  { id: "en-GB-SoniaNeural", label: "Sonia", note: "english, british", lang: "english", gender: "f", accent: "britannique" },
  { id: "en-US-GuyNeural", label: "Guy", note: "english, american", lang: "english", gender: "m", accent: "américain" },
  { id: "es-ES-ElviraNeural", label: "Elvira", note: "español", lang: "spanish", gender: "f", accent: "espagnol" },
];

/** Zin's own voice — the little fox who lives on /agent.
 *
 * Kept out of `EDGE_VOICES` on purpose: that list is what a person picks from, and it is a list you
 * can read. This is not a choice, it is the app talking, so the copilot bar asks for `preset=jmara`
 * and gets the same voice every time. English gets the young one, because a fox with a newsreader's
 * chest voice is a different character; Darija follows the same voice the studio speaks in (T126: Amina).
 */
export const ZIN_VOICE: Partial<Record<SpeechLanguage, string>> = {
  darija: "ar-DZ-AminaNeural",
  arabic: "ar-DZ-AminaNeural",
  english: "en-US-AnaNeural",
  french: "fr-FR-DeniseNeural",
  spanish: "es-ES-ElviraNeural",
  other: "en-US-AnaNeural",
};

/** Every id `preset=jmara` may ask for — the route has to accept these, and nothing else extra. */
export const ZIN_VOICE_IDS: string[] = Array.from(new Set(Object.values(ZIN_VOICE))) as string[];

/** The voice a language starts on when nobody picked one. */
export const EDGE_DEFAULT: Partial<Record<SpeechLanguage, string>> = {
  darija: "ar-DZ-AminaNeural",
  /* Fusha is read by a voice trained on it; the Moroccan voice reads written MSA with a Moroccan
     accent, which is right for Darija and wrong for الفصحى */
  arabic: "ar-SA-HamedNeural",
  french: "fr-FR-DeniseNeural",
  english: "en-GB-SoniaNeural",
  spanish: "es-ES-ElviraNeural",
};

/** The endpoint's language tag for a voice id: `ar-MA-MounaNeural` → `ar-MA`. */
export function voiceLang(voiceId: string): string {
  const parts = voiceId.split("-");
  return parts.length >= 2 ? `${parts[0]}-${parts[1]}` : "en-US";
}

/** Nobody may smuggle markup into the SSML: the endpoint reads it as instructions. */
export function ssmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** One turn of SSML. Rate and pitch are the persona's, as a signed percentage and Hz. */
export function ssmlFor(text: string, voiceId: string, options: { rate?: number; pitch?: number } = {}): string {
  const rate = Math.round(((options.rate ?? 1) - 1) * 100);
  const pitch = Math.round(((options.pitch ?? 1) - 1) * 50);
  return [
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${voiceLang(voiceId)}'>`,
    `<voice name='${voiceId}'>`,
    `<prosody rate='${rate >= 0 ? "+" : ""}${rate}%' pitch='${pitch >= 0 ? "+" : ""}${pitch}Hz'>`,
    ssmlEscape(text),
    "</prosody></voice></speak>",
  ].join("");
}

/** Where the endpoint's own voice list came from — quoted so the page can say it without guessing. */
export const EDGE_VOICE_COUNT = 322;
