import { loadConfig, resolveKey } from "@/router/config";

import { VoiceError } from "./errors";

/* Speech to text with OpenAI's Whisper (github.com/openai/whisper), large-v3,
   served free by Groq with the key saved in the AI Router: 2,000 requests and
   8 hours of audio a day, 7,200 audio seconds an hour. Server-only module. */

const BASE = "https://api.groq.com/openai/v1/audio";
export const STT_MODELS = { fast: "whisper-large-v3-turbo", accurate: "whisper-large-v3" } as const;
export type SttModel = keyof typeof STT_MODELS;

export type Segment = { start: number; end: number; text: string };
export type Transcript = { text: string; language: string; duration: number; segments: Segment[]; model: string };

/* Whisper has no Darija of its own: it is Arabic, nudged by a Darija prompt
   so the words stay Moroccan rather than turning into Standard Arabic. */
const DARIJA_PROMPT = "هادي هضرة بالدارجة المغربية، كنكتبو كيفما كنهضرو.";

/* What Whisper "hears" in silence, music or a beep — the endings of the
   videos it learned from. A line made only of one of these is dropped. */
const HALLUCINATIONS = new Set(
  [
    "you",
    "thank you",
    "thanks for watching",
    "thank you for watching",
    "thank you so much for watching",
    "please subscribe",
    "subscribe",
    "merci d'avoir regardé",
    "sous-titres réalisés par la communauté d'amara.org",
    "sous-titrage st' 501",
    "اشتركوا في القناة",
    "اشترك في القناة",
    "لا تنسوا الاشتراك في القناة",
    "شكرا للمشاهدة",
    "شكرا لكم على المشاهدة",
    "ترجمة نانسي قنقر",
    "موسيقى",
  ].map(normalize),
);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s.,!?؟،…♪"'«»()[\]-]+/g, " ")
    .trim();
}

function isNoise(text: string): boolean {
  const plain = normalize(text);
  return !plain || HALLUCINATIONS.has(plain);
}

export async function transcribe(input: {
  bytes: Buffer;
  name: string;
  type: string;
  /** ISO 639-1 code, "darija", or "" for automatic */
  language?: string;
  model?: SttModel;
  task?: "transcribe" | "translate";
}): Promise<Transcript> {
  const config = await loadConfig();
  const { key } = resolveKey(config, "groq");
  if (!key) {
    throw new VoiceError(
      400,
      "Speech to text runs Whisper on Groq for free — add your free Groq key in the Router (console.groq.com/keys) first.",
    );
  }
  const translate = input.task === "translate";
  /* only large-v3 translates (to English) */
  const model = translate ? STT_MODELS.accurate : STT_MODELS[input.model ?? "fast"] ?? STT_MODELS.fast;
  const language = (input.language ?? "").trim().toLowerCase();

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.type || "application/octet-stream" }), input.name || "audio.wav");
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("temperature", "0");
  if (!translate) {
    form.append("timestamp_granularities[]", "segment");
    if (language === "darija") {
      form.append("language", "ar");
      form.append("prompt", DARIJA_PROMPT);
    } else if (/^[a-z]{2}$/.test(language)) form.append("language", language);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}/${translate ? "translations" : "transcriptions"}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    });
  } catch (caught) {
    throw new VoiceError(502, `Groq did not answer: ${caught instanceof Error ? caught.message : String(caught)}`);
  }
  const text = await response.text();
  if (!response.ok) throw new VoiceError(response.status === 400 ? 400 : 502, describe(response.status, text, response.headers));

  const json = JSON.parse(text) as {
    text?: string;
    language?: string;
    duration?: number;
    segments?: { start?: number; end?: number; text?: string }[];
  };
  const all = (json.segments ?? []).map((segment) => ({
    start: Number(segment.start) || 0,
    end: Number(segment.end) || 0,
    text: (segment.text ?? "").trim(),
  }));
  const segments = all.filter((segment) => !isNoise(segment.text));
  const whole = (json.text ?? "").trim();
  return {
    text: segments.length === all.length && !isNoise(whole) ? whole : segments.map((segment) => segment.text).join(" "),
    language: json.language ?? (language === "darija" ? "arabic" : language),
    duration: Number(json.duration) || 0,
    segments,
    model,
  };
}

function describe(status: number, body: string, headers: Headers): string {
  let message = body.slice(0, 300);
  try {
    message = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? message;
  } catch {
    /* not JSON */
  }
  if (status === 401 || status === 403) return "Groq refused the key — check it in the Router (console.groq.com/keys).";
  if (status === 413) return "This piece of audio is too big for Groq (25 MB at most).";
  if (status === 429) {
    const wait = Number(headers.get("retry-after"));
    return `Groq's free Whisper limit is reached for now (about 2 hours of audio an hour, 8 a day)${wait > 0 ? ` — try again in ${Math.ceil(wait)} s` : " — try again a bit later"}.`;
  }
  return `Whisper (Groq) ${status}: ${message}`;
}
