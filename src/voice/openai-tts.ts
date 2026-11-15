/* OpenAI's voices — rung 1, and the reason the ladder is now six rungs.
 *
 * What this key can do, checked before a line of this file was written: `/v1/models` answers 200
 * with 128 models, `audio/speech` answers 200 with a real MP3 for `gpt-4o-mini-tts`, and the
 * transcription models (`whisper-1`, `gpt-4o-transcribe`) answer too.
 *
 * Where it sits, and why:
 *
 *   - ENGLISH / FRENCH / SPANISH: below ElevenLabs (that is a studio, this is a very good voice),
 *     above Edge (which is free but flat), and above everything else.
 *   - DARIJA: not on the ladder at all. Mouna and Jamal are Moroccan; this voice reads the same
 *     sentence correctly and not once like a person from here. A key does not fix an accent.
 *   - ANY LANGUAGE, BY NAME: `engine=openai` works for whoever asks, like `engine=eleven` does.
 *
 * Two things it is careful about, the same two as eleven.ts: a refusal is remembered in the
 * process (so a key with no credit costs one 429, not one per visitor), and every failure keeps the
 * provider's own words so the page can say what actually happened.
 *
 * Server-only: it holds a key.
 */

import { mp3Seconds } from "./keyless";
import type { SpeechLanguage } from "./language";
import { OPENAI_DEFAULT, OPENAI_TTS_FALLBACK_MODEL, OPENAI_TTS_MODEL, OPENAI_VOICES } from "./openai-voices";
import { chunkForRead } from "./pro";

export { OPENAI_DEFAULT, OPENAI_VOICES, OPENAI_ZIN_VOICE, type OpenAIVoice } from "./openai-voices";

const BASE = "https://api.openai.com/v1/audio/speech";
/** the API's own limit is 4 096 characters of input; stay well under it per piece */
const PIECE_CHARS = 900;

export type OpenAIFailure = "no-key" | "spent" | "key" | "voice" | "network";
export class OpenAIError extends Error {
  readonly failure: OpenAIFailure;
  constructor(failure: OpenAIFailure, message: string) {
    super(message);
    this.name = "OpenAIError";
    this.failure = failure;
  }
}

/* The rung remembers its own refusals: a key with no credit, or a key that was revoked, is not news
   on the next request. In-process, like eleven.ts, because a shared cache is another thing to break. */
let skipUntil = 0;
let skipWhy = "";
const refusedVoices = new Set<string>();

export function openaiKey(): string {
  return (process.env.OPENAI_API_KEY ?? "").trim();
}

export function openaiTtsAvailable(): { up: boolean; why: string } {
  if (!openaiKey()) return { up: false, why: "ma kaynch OPENAI_API_KEY" };
  if (Date.now() < skipUntil) return { up: false, why: skipWhy };
  return { up: true, why: "" };
}

/** For the audit and the voice page: clear what was learned in this process. */
export function openaiTtsReset(): void {
  skipUntil = 0;
  skipWhy = "";
  refusedVoices.clear();
}

function pause(reason: string, ms: number): void {
  skipUntil = Date.now() + ms;
  skipWhy = reason;
}

export type OpenAISpeech = {
  audio: Buffer;
  mime: string;
  voice: string;
  label: string;
  model: string;
  pieces: number;
  seconds: number;
  lang: SpeechLanguage;
};

/** One piece, one request. The failure mapping is the provider's own words, kept. */
async function speakPiece(text: string, voice: string, model: string, speed: number): Promise<Buffer> {
  const key = openaiKey();
  if (!key) throw new OpenAIError("no-key", "OPENAI_API_KEY ma kaynch");
  let response: Response;
  try {
    response = await fetch(BASE, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        voice,
        input: text,
        response_format: "mp3",
        speed,
        /* a fox, not a newsreader: the instruction only exists on the newer model, which is why the
           older one is the fallback rather than the default */
        ...(model === OPENAI_TTS_MODEL ? { instructions: "Speak warmly and clearly, at an easy pace, like a friendly assistant." } : {}),
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    throw new OpenAIError("network", error instanceof Error ? error.message : String(error));
  }
  if (response.ok) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1_000) throw new OpenAIError("network", `rje3 ghir ${buffer.length} bytes`);
    return buffer;
  }
  const body = (await response.text().catch(() => "")).slice(0, 300);
  if (response.status === 401 || response.status === 403) {
    pause("l-key dyal OpenAI ma bqatch khdama", 60 * 60_000);
    throw new OpenAIError("key", `OpenAI 401: ${body}`);
  }
  if (response.status === 402 || response.status === 429) {
    pause("l-credit wla l-limit dyal OpenAI msali", 15 * 60_000);
    throw new OpenAIError("spent", `OpenAI ${response.status}: ${body}`);
  }
  if (/voice/i.test(body) && response.status === 400) {
    refusedVoices.add(voice);
    throw new OpenAIError("voice", `OpenAI 400: ${body}`);
  }
  throw new OpenAIError("network", `OpenAI ${response.status}: ${body}`);
}

/** Ask once whether the key can actually speak — the difference between "a key exists" and "a key
 *  with credit on it". One short request, then the answer is remembered like any other refusal, so
 *  /api/keys costs nothing while the account is empty. */
export async function openaiTtsProbe(): Promise<{ up: boolean; why: string }> {
  const state = openaiTtsAvailable();
  if (!state.up) return state;
  try {
    await speakPiece("ok", OPENAI_DEFAULT.english ?? "coral", OPENAI_TTS_MODEL, 1);
    return { up: true, why: "l-key khdama · sawt OpenAI kayn" };
  } catch (error) {
    const after = openaiTtsAvailable();
    return { up: false, why: after.why || (error instanceof Error ? error.message : String(error)) };
  }
}

/** Reads the text in pieces and hands back one MP3, plus how long it really is. */
export async function speakOpenAI(
  text: string,
  options: { voice?: string; lang?: SpeechLanguage; speed?: number; maxChars?: number } = {},
): Promise<OpenAISpeech> {
  const lang = options.lang ?? "english";
  const asked = options.voice ?? "";
  const known = OPENAI_VOICES.some((row) => row.id === asked);
  const voice = known && !refusedVoices.has(asked) ? asked : (OPENAI_DEFAULT[lang] ?? "coral");
  const pieces = chunkForRead(text, options.maxChars ?? PIECE_CHARS);
  if (!pieces.length) throw new OpenAIError("network", "ma kaynch chi 7aja n9raha");

  const clips: Buffer[] = [];
  for (const piece of pieces) {
    try {
      clips.push(await speakPiece(piece, voice, OPENAI_TTS_MODEL, options.speed ?? 1));
    } catch (error) {
      /* the instruction-carrying model can be unavailable on some keys; the plain one still works */
      const model: string = OPENAI_TTS_MODEL;
      if (error instanceof OpenAIError && error.failure === "network" && model !== OPENAI_TTS_FALLBACK_MODEL) {
        clips.push(await speakPiece(piece, voice, OPENAI_TTS_FALLBACK_MODEL, options.speed ?? 1));
      } else {
        throw error;
      }
    }
  }

  const audio = Buffer.concat(clips);
  const seconds = clips.reduce((total, clip) => total + mp3Seconds(clip), 0);
  return {
    audio,
    mime: "audio/mpeg",
    voice,
    label: OPENAI_VOICES.find((row) => row.id === voice)?.label ?? voice,
    model: OPENAI_TTS_MODEL,
    pieces: clips.length,
    seconds: Math.round(seconds * 100) / 100,
    lang,
  };
}
