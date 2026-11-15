import { arabiziIfDarija, type SpeechLanguage } from "./language";
import { chunkForRead, KEYLESS_CHARS, KEYLESS_LANG } from "./pro";
import { VoiceError } from "./errors";

/* A voice with no key, no account and no quota.
 *
 * The Gemini voices are better, and they are the first rung of the ladder — but they have a daily
 * allowance, and on the day the allowance is gone a face with no voice is a broken face. This is the
 * rung under it: the public read-aloud endpoint Google uses on translate.google.com. No key, no
 * sign-in, about a hundred milliseconds a sentence.
 *
 * It is used honestly:
 *   · the text is cut at sentence ends before it goes (the endpoint refuses a request over ~200
 *     characters, so a long answer becomes several requests, in order);
 *   · Darija written in Latin letters is turned into Arabic letters first — that is the difference
 *     between a voice that reads it and a voice that spells it;
 *   · and the reply says which engine spoke, in a header, so no page can pretend the good voice
 *     answered when it did not.
 *
 * Server-only module.
 */

const ENDPOINT = "https://translate.google.com/translate_tts";

/** One request. Returns MP3 bytes. */
async function readPiece(piece: string, tl: string, signal: AbortSignal): Promise<Buffer> {
  const url = `${ENDPOINT}?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(piece)}`;
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      cache: "no-store",
      headers: {
        /* a plain, honest user agent: this is the endpoint's public web player being used the way the
           web player uses it */
        "user-agent": "Mozilla/5.0 (compatible; Zin/1.0; +https://luxora-studio-blush.vercel.app)",
        accept: "audio/mpeg,*/*",
      },
    });
  } catch (caught) {
    throw new VoiceError(502, `l-voice l-keyless ma jawebch (${caught instanceof Error ? caught.message : String(caught)}).`);
  }
  if (response.status === 429) throw new VoiceError(429, "l-voice l-keyless 3ndo 7edd dyal l-talabat — 3awd men be3d chwiya.");
  if (!response.ok) throw new VoiceError(502, `l-voice l-keyless rje3 ${response.status}.`);
  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length < 512 || audio.subarray(0, 3).toString("latin1") === "<!d") {
    throw new VoiceError(502, "l-voice l-keyless rje3 chi 7aja machi sawt.");
  }
  return audio;
}

export type KeylessSpeech = { audio: Buffer; mime: string; pieces: number; seconds: number; lang: string };

/** Reads the text aloud in the keyless voice: chunked, in order, as one MP3. */
export async function speakKeyless(
  text: string,
  lang: SpeechLanguage,
  options: { signal?: AbortSignal; max?: number } = {},
): Promise<KeylessSpeech> {
  const tl = KEYLESS_LANG[lang];
  if (!tl) throw new VoiceError(400, `l-voice l-keyless ma kay9rach-ch ${lang} — khdem b Gemini wla b sawt l-device.`);
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new VoiceError(400, "Kteb chi 7aja bach n9raha.");
  const limit = Math.min(options.max ?? 1500, 3000);
  if (clean.length > limit) throw new VoiceError(400, `Twil bzzaf: ${limit} 7arf f l-marra.`);

  /* Darija in Latin letters is read as letters unless it first becomes Arabic letters */
  const prepared = lang === "darija" || lang === "arabic" ? arabiziIfDarija(clean).text : clean;
  const pieces = chunkForRead(prepared.replace(/[\u200e\u200f]/g, ""), KEYLESS_CHARS);
  const signal = options.signal ?? AbortSignal.timeout(45_000);

  const parts: Buffer[] = [];
  for (const piece of pieces) {
    /* a placeholder for a pause cannot be encoded without a decoder, so the pieces are simply
       joined: the endpoint already leaves a little air at the end of each one */
    parts.push(await readPiece(piece, tl, signal));
  }
  const audio = Buffer.concat(parts);
  return { audio, mime: "audio/mpeg", pieces: pieces.length, seconds: mp3Seconds(audio), lang: tl };
}

/** Duration of an MP3 by counting frames — no decoder needed, and no guessing from the file size. */
export function mp3Seconds(mp3: Buffer): number {
  let offset = 0;
  let frames = 0;
  let samples = 0;
  let rate = 24_000;
  while (offset + 4 <= mp3.length) {
    if (mp3[offset] !== 0xff || (mp3[offset + 1]! & 0xe0) !== 0xe0) {
      offset += 1;
      continue;
    }
    const version = (mp3[offset + 1]! >> 3) & 0x03;
    const bitrateIndex = (mp3[offset + 2]! >> 4) & 0x0f;
    const rateIndex = (mp3[offset + 2]! >> 2) & 0x03;
    const padding = (mp3[offset + 2]! >> 1) & 0x01;
    const table: Record<number, number> = { 0: 11_025, 1: 12_000, 2: 8_000 };
    const byVersion: Record<number, number[]> = {
      3: [44_100, 48_000, 32_000], // MPEG 1
      2: [22_050, 24_000, 16_000], // MPEG 2
      0: [11_025, 12_000, 8_000], // MPEG 2.5
    };
    const bitrates: Record<number, number[]> = {
      3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
      2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
      0: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
    };
    const sampleRate = byVersion[version]?.[rateIndex] ?? table[2]!;
    const bitrate = (bitrates[version]?.[bitrateIndex] ?? 0) * 1000;
    if (!bitrate) {
      offset += 1;
      continue;
    }
    const frameLength = Math.floor(((version === 3 ? 144 : 72) * bitrate) / sampleRate) + padding;
    if (frameLength < 4) break;
    samples += version === 3 ? 1152 : 576;
    rate = sampleRate;
    frames += 1;
    offset += frameLength;
  }
  return frames ? Number((samples / rate).toFixed(3)) : 0;
}
