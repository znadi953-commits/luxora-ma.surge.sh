/* ElevenLabs — the good voices, and their short leash.
 *
 * The key proved itself on the first try: it authenticates (the scoped 401s say "missing permission
 * user_read / voices_read / models_read", which is a key that exists and is limited, not a wrong
 * key), and text-to-speech answers 200 with a real MP3 for the voices a free plan is allowed to use.
 * The dashboard's own lists are closed to this key, so the voice list below is not pulled from the
 * API: it is the six default voices that were each played here before they were written down, and
 * the ones that answer `paid_plan_required` (the library voices) are left out on purpose.
 *
 * Three things this file is careful about:
 *
 *   1. WHERE IT IS USED. A free plan is 10 000 characters a month. Twelve readings of a long answer
 *      and it is gone. So ElevenLabs is rung 0 for English, French and Spanish — the languages it
 *      is best at — and the Moroccan Edge voices keep Darija, where a native accent matters more
 *      than a studio microphone. Anyone can still ask for it by name in any language.
 *
 *   2. WHEN IT STOPS. A quota that is spent is not news on the next request: the first refusal is
 *      remembered here, in the process, and the rung is skipped for a while instead of making every
 *      person wait for the same 402. The same goes for a key that is no longer valid.
 *
 *   3. WHAT IT SAYS. Every failure keeps the provider's own words, so the page can tell a visitor
 *      "l-quota dyal ElevenLabs msalya" instead of "voice failed".
 *
 * Server-only: it holds a key.
 */

import { ELEVEN_DEFAULT, ELEVEN_MODEL_LANG, ELEVEN_VOICES } from "./eleven-voices";
import { chunkForRead } from "./pro";
import { mp3Seconds } from "./keyless";
import type { SpeechLanguage } from "./language";

/* the list and the defaults are re-exported so a caller has one place to look */
export { ELEVEN_DEFAULT, ELEVEN_MODEL_LANG, ELEVEN_VOICES, type ElevenVoice } from "./eleven-voices";

const BASE = "https://api.elevenlabs.io/v1/text-to-speech";

export type ElevenFailure = "no-key" | "spent" | "key" | "voice" | "network";

export class ElevenError extends Error {
  readonly failure: ElevenFailure;
  constructor(failure: ElevenFailure, message: string) {
    super(message);
    this.failure = failure;
  }
}

/* the rung remembers its own refusals: a spent quota is skipped for half an hour, a dead key for
   longer, and a voice the plan does not allow is skipped for good in this process */
let skipUntil = 0;
let reason = "";
const refusedVoices = new Set<string>();

export function elevenKey(): string {
  return (process.env.ELEVENLABS_API_KEY ?? "").trim();
}

export function elevenAvailable(at = Date.now()): { up: boolean; why: string } {
  if (!elevenKey()) return { up: false, why: "ma kaynch key dyal ElevenLabs f l-server" };
  if (at < skipUntil) return { up: false, why: reason };
  return { up: true, why: "" };
}

/** For the tests, and for a redeploy to clear the memo without a restart. */
export function elevenReset(): void {
  skipUntil = 0;
  reason = "";
  refusedVoices.clear();
}

function skip(failure: ElevenFailure, message: string, minutes: number): ElevenError {
  skipUntil = Date.now() + minutes * 60_000;
  reason = message;
  return new ElevenError(failure, message);
}

/** The voice to use: the one asked for, or the first one for the language that this plan has not
 *  already refused. Returns "" only when every voice for that language has been refused. */
export function elevenVoice(lang: SpeechLanguage, wanted?: string): string {
  if (wanted && ELEVEN_VOICES.some((row) => row.id === wanted)) {
    /* a voice that was asked for by name is never swapped for another one behind the person's
       back — the caller decides what to do when it is refused */
    return refusedVoices.has(wanted) ? "" : wanted;
  }
  const preferred = ELEVEN_DEFAULT[lang];
  if (preferred && !refusedVoices.has(preferred)) return preferred;
  const forLang = ELEVEN_VOICES.filter((row) => row.langs.includes(lang) && !refusedVoices.has(row.id));
  return forLang[0]?.id ?? ELEVEN_VOICES.find((row) => !refusedVoices.has(row.id))?.id ?? "";
}

export type ElevenSpeech = {
  audio: Buffer;
  mime: "audio/mpeg";
  voice: string;
  label: string;
  model: string;
  pieces: number;
  seconds: number;
};

/** One piece of text, one request. The API caps a request by characters, not by turns. */
async function speakPiece(text: string, voice: string, model: string, signal: AbortSignal): Promise<Buffer> {
  const response = await fetch(`${BASE}/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": elevenKey(), "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.15, use_speaker_boost: true } }),
    signal,
  });
  if (response.ok) return Buffer.from(await response.arrayBuffer());

  /* the provider's own words, and what they mean for this rung */
  const detail = await response.text().catch(() => "");
  const code = /"code"\s*:\s*"([a-z_]+)"/.exec(detail)?.[1] ?? "";
  if (response.status === 401) throw skip("key", "ElevenLabs: l-key ma m9abla-ch", 60);
  if (code === "paid_plan_required") {
    refusedVoices.add(voice);
    throw new ElevenError("voice", "ElevenLabs: had s-sawt khass plan mkhelsa");
  }
  if (response.status === 402 || /quota/i.test(detail)) {
    throw skip("spent", "ElevenLabs: l-quota msalya (10 000 char f chhar)", 30);
  }
  if (response.status === 429) throw skip("spent", "ElevenLabs: bezzaf dyal tleb — 3awd men be3d", 5);
  throw new ElevenError("network", `ElevenLabs ${response.status}: ${detail.slice(0, 120)}`);
}

/** Reads the text with a professional voice, in pieces, and hands back one MP3. */
export async function speakEleven(
  text: string,
  options: { voice?: string; lang?: SpeechLanguage; maxChars?: number; signal?: AbortSignal } = {},
): Promise<ElevenSpeech> {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new ElevenError("network", "ElevenLabs: walou ma kayn nqra");
  if (!elevenKey()) throw new ElevenError("no-key", "ElevenLabs: ma kaynch key f l-server");

  const lang = options.lang ?? "english";
  const voice = elevenVoice(lang, options.voice);
  if (!voice || (options.voice && refusedVoices.has(options.voice))) {
    throw new ElevenError("voice", "ElevenLabs: had s-sawt ma msmo7ch f had plan");
  }
  const model = ELEVEN_MODEL_LANG[lang] ?? "eleven_multilingual_v2";
  /* the API's own limit for one request is generous, but a long answer should still start speaking
     before it is all synthesised: the same splitter as the rest of the voice code */
  const pieces = chunkForRead(clean, options.maxChars ?? 900);

  const clips: Buffer[] = [];
  for (const piece of pieces) {
    clips.push(await speakPiece(piece, voice, model, options.signal ?? AbortSignal.timeout(45_000)));
  }
  const audio = Buffer.concat(clips);
  return {
    audio,
    mime: "audio/mpeg",
    voice,
    label: ELEVEN_VOICES.find((row) => row.id === voice)?.label ?? voice,
    model,
    pieces: pieces.length,
    seconds: mp3Seconds(audio),
  };
}
