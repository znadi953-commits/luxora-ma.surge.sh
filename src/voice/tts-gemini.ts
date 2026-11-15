import { loadConfig, resolveKey } from "@/router/config";

import { VoiceError } from "./errors";
import { joinPcm, parseWav, type Pcm } from "./wav";

/* Text to speech with Google's Gemini TTS models on the free tier of the
   Gemini key the studio already uses: 30 voices that read any language,
   Darija included (best in Arabic letters). Each model allows about 3
   requests a minute for free, so a busy one hands over to the next.
   Server-only module. */

const MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"];
const PIECE_CHARS = 1200;
export const MAX_GEMINI_CHARS = 3000;

export const GEMINI_VOICES = [
  { id: "Kore", label: "Kore", gender: "female", tone: "firm" },
  { id: "Aoede", label: "Aoede", gender: "female", tone: "breezy" },
  { id: "Leda", label: "Leda", gender: "female", tone: "youthful" },
  { id: "Zephyr", label: "Zephyr", gender: "female", tone: "bright" },
  { id: "Sulafat", label: "Sulafat", gender: "female", tone: "warm" },
  { id: "Despina", label: "Despina", gender: "female", tone: "smooth" },
  { id: "Callirrhoe", label: "Callirrhoe", gender: "female", tone: "easy-going" },
  { id: "Achernar", label: "Achernar", gender: "female", tone: "soft" },
  { id: "Vindemiatrix", label: "Vindemiatrix", gender: "female", tone: "gentle" },
  { id: "Gacrux", label: "Gacrux", gender: "female", tone: "mature" },
  { id: "Orus", label: "Orus", gender: "male", tone: "firm" },
  { id: "Charon", label: "Charon", gender: "male", tone: "informative" },
  { id: "Puck", label: "Puck", gender: "male", tone: "upbeat" },
  { id: "Fenrir", label: "Fenrir", gender: "male", tone: "excitable" },
  { id: "Achird", label: "Achird", gender: "male", tone: "friendly" },
  { id: "Algieba", label: "Algieba", gender: "male", tone: "smooth" },
  { id: "Iapetus", label: "Iapetus", gender: "male", tone: "clear" },
  { id: "Sadaltager", label: "Sadaltager", gender: "male", tone: "knowledgeable" },
  { id: "Algenib", label: "Algenib", gender: "male", tone: "gravelly" },
  { id: "Zubenelgenubi", label: "Zubenelgenubi", gender: "male", tone: "casual" },
] as const;

const cooling = ((globalThis as typeof globalThis & { __ohfTtsCooling?: Map<string, number> }).__ohfTtsCooling ??= new Map());

export function geminiVoice(id: unknown): string {
  return GEMINI_VOICES.find((voice) => voice.id === id)?.id ?? "Kore";
}

/** Reads the text aloud and returns one WAV (24 kHz mono). */
export async function speakGemini(text: string, voice: string): Promise<Buffer> {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new VoiceError(400, "Write the text to read first.");
  if (clean.length > MAX_GEMINI_CHARS) throw new VoiceError(400, `That is too long for one go — ${MAX_GEMINI_CHARS} characters at most.`);
  const config = await loadConfig();
  const { key } = resolveKey(config, "gemini");
  if (!key) throw new VoiceError(400, "The voices use the free Gemini key — add one in the Router (aistudio.google.com/apikey).");

  const pieces: Pcm[] = [];
  for (const piece of split(clean)) pieces.push(await speakPiece(piece, geminiVoice(voice), key));
  return joinPcm(pieces);
}

async function speakPiece(text: string, voice: string, key: string): Promise<Pcm> {
  const now = Date.now();
  const order = [...MODELS.filter((model) => (cooling.get(model) ?? 0) <= now), ...MODELS.filter((model) => (cooling.get(model) ?? 0) > now)];
  let last = "";
  for (const model of order) {
    let response: Response;
    try {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          /* the text only: these models read instructions aloud too */
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
        signal: AbortSignal.timeout(90_000),
        cache: "no-store",
      });
    } catch (caught) {
      last = caught instanceof Error ? caught.message : String(caught);
      continue;
    }
    const body = await response.text();
    if (!response.ok) {
      const wait = Number(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1]) || 60;
      if (response.status === 429) {
        cooling.set(model, Date.now() + wait * 1000);
        /* an honest sentence: a minute of wait and a whole day of wait are not the same thing */
        last =
          wait > 3600
            ? `the free voice allowance is finished for today (it comes back in ${Math.ceil(wait / 3600)} h) — until then the device's own voice is the one that works`
            : `the free voice quota is used for this minute — try again in ${Math.ceil(wait)} s`;
        continue;
      }
      if (response.status === 404 || response.status === 400 || response.status >= 500) {
        if (response.status === 404) cooling.set(model, Date.now() + 6 * 3600_000);
        last = errorMessage(body) || `Gemini ${response.status}`;
        continue;
      }
      if (response.status === 401 || response.status === 403) throw new VoiceError(400, "Google refused the Gemini key — check it in the Router.");
      last = errorMessage(body) || `Gemini ${response.status}`;
      continue;
    }
    const pcm = audioOf(body);
    if (pcm) return pcm;
    last = "Gemini returned no audio";
  }
  throw new VoiceError(429, `Could not read it aloud: ${last}.`);
}

function audioOf(body: string): Pcm | null {
  let json: { candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[] };
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const inline = json.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!inline?.data) return null;
  const bytes = Buffer.from(inline.data, "base64");
  const wav = parseWav(bytes);
  if (wav) return wav;
  /* raw PCM: audio/L16;codec=pcm;rate=24000 */
  const rate = Number(/rate=(\d+)/.exec(inline.mimeType ?? "")?.[1]) || 24_000;
  return { sampleRate: rate, channels: 1, bits: 16, data: bytes };
}

function errorMessage(body: string): string {
  try {
    return ((JSON.parse(body) as { error?: { message?: string } }).error?.message ?? "").slice(0, 200);
  } catch {
    return body.slice(0, 200);
  }
}

/** Pieces of about PIECE_CHARS characters, cut after a sentence when possible. */
function split(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > PIECE_CHARS) {
    const window = rest.slice(0, PIECE_CHARS);
    const cut = Math.max(window.lastIndexOf(". "), window.lastIndexOf("! "), window.lastIndexOf("? "), window.lastIndexOf("، "), window.lastIndexOf("؟ "));
    const at = cut > PIECE_CHARS / 2 ? cut + 1 : window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : PIECE_CHARS;
    pieces.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) pieces.push(rest);
  return pieces;
}
