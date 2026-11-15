import { loadConfig, resolveKey } from "@/router/config";

import { VoiceError } from "./errors";

/* Speech to text with OpenAI's Whisper (github.com/openai/whisper), large-v3,
   served free by Groq with the key saved in the AI Router: 2,000 requests and
   8 hours of audio a day, 7,200 audio seconds an hour. Server-only module. */

const BASE = "https://api.groq.com/openai/v1/audio";
/* The second Whisper door (T110): the owner's OpenAI key. Groq is still first — it is free and
   faster — but "no Groq key" used to mean "no transcription at all", which is a silly thing for a
   site to say when it holds an OpenAI key. OpenAI's model for this is `whisper-1`. */
const OPENAI_BASE = "https://api.openai.com/v1/audio";
const OPENAI_STT_MODEL = "whisper-1";
export const STT_MODELS = { fast: "whisper-large-v3-turbo", accurate: "whisper-large-v3" } as const;
export type SttModel = keyof typeof STT_MODELS;

export type Segment = { start: number; end: number; text: string };
export type Transcript = {
  text: string;
  language: string;
  duration: number;
  segments: Segment[];
  model: string;
  /** which letters Whisper actually used */
  script: "latin" | "arabic" | "mixed" | "none";
  /** the tag we sent, "" when we let Whisper guess */
  tag: string;
};

/* Whisper has no Darija of its own: it is Arabic, nudged by a Darija prompt
   so the words stay Moroccan rather than turning into Standard Arabic.

   Whisper's own diagrams say the rest: the <|lang|> tag picks the language AND
   its alphabet, and the prompt is a real decoder prefix that carries the STYLE
   of the preview. So <|ar|> can only ever write Arabic letters — Darija in
   Latin letters is unreachable while that tag is on. The escape is the same
   mechanism: drop the tag and let a Latin-Darija preview teach the decoder the
   alphabet (the "custom vocabulary / prompting" box in the diagram). */
const DARIJA_PROMPT = "هادي هضرة بالدارجة المغربية، كنكتبو كيفما كنهضرو.";

/* A preview written the way the user writes: Latin letters, 3/7/9/kh/gh/ch,
   English technical words left alone. Whisper copies this style. */
const DARIJA_LATIN_PROMPT =
  "Salam, kifach nta? Bghit n3ref chno kayn f had l-site, o wach l-code m2emmen. " +
  "3andi bzaf l-adawat: security_audit, skill_scan, verify, reverse_site. Dir liya audit o chouf had l-mochkil mzyan 3afak.";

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

/** Which alphabet the transcript came back in — the thing that decides whether
    a Darija speaker still has to be translated before the model reads them. */
export function scriptOf(text: string): Transcript["script"] {
  const letters = [...text].filter((ch) => /[a-z\u0600-\u06FF]/i.test(ch));
  if (!letters.length) return "none";
  const arabic = letters.filter((ch) => /[\u0600-\u06FF]/.test(ch)).length;
  const share = arabic / letters.length;
  if (share > 0.6) return "arabic";
  if (share < 0.1) return "latin";
  return "mixed";
}

export async function transcribe(input: {
  bytes: Buffer;
  name: string;
  type: string;
  /** ISO 639-1 code, "darija" (Arabic letters), "latin" (Latin Darija), or "" for automatic */
  language?: string;
  model?: SttModel;
  task?: "transcribe" | "translate";
}): Promise<Transcript> {
  const config = await loadConfig();
  const { key } = resolveKey(config, "groq");
  const openaiKey = (process.env.OPENAI_API_KEY ?? "").trim();
  if (!key && !openaiKey) {
    throw new VoiceError(
      400,
      "Speech to text runs Whisper on Groq for free — add your free Groq key in the Router (console.groq.com/keys) first, or an OpenAI key for the paid Whisper.",
    );
  }
  /* which door: Groq when there is a key for it, otherwise OpenAI's own Whisper */
  const base = key ? BASE : OPENAI_BASE;
  const auth = key || openaiKey;
  const modelName = key ? "" : OPENAI_STT_MODEL;
  const translate = input.task === "translate";
  /* only large-v3 translates (to English) */
  const model = translate ? STT_MODELS.accurate : STT_MODELS[input.model ?? "fast"] ?? STT_MODELS.fast;
  const language = (input.language ?? "").trim().toLowerCase();
  /* "latin" = Darija in Latin letters: no <|lang|> tag, a Latin preview instead */
  const wantsLatin = language === "latin";
  const tag = wantsLatin ? "" : language === "darija" ? "ar" : /^[a-z]{2}$/.test(language) ? language : "";

  const build = (withPrompt: boolean, forcedTag = tag) => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(input.bytes)], { type: input.type || "application/octet-stream" }), input.name || "audio.wav");
    form.append("model", modelName || model);
    form.append("response_format", "verbose_json");
    form.append("temperature", "0");
    if (translate) return form;
    form.append("timestamp_granularities[]", "segment");
    if (forcedTag) form.append("language", forcedTag);
    if (withPrompt) form.append("prompt", forcedTag === "ar" ? DARIJA_PROMPT : DARIJA_LATIN_PROMPT);
    return form;
  };

  let form = build(true);

  let response: Response;
  try {
    response = await fetch(`${base}/${translate ? "translations" : "transcriptions"}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auth}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    });
  } catch (caught) {
    throw new VoiceError(502, `the speech-to-text provider did not answer: ${caught instanceof Error ? caught.message : String(caught)}`);
  }
  let text = await response.text();
  if (!response.ok) {
    const firstWhy = describe(response.status, text, response.headers);
    /* Groq refused (no key on the account, rate limit, an outage) and there is an OpenAI key:
       the same audio goes to the paid Whisper once, and its answer is the answer. */
    if (key && openaiKey && response.status !== 400) {
      const paidForm = build(true);
      paidForm.set("model", OPENAI_STT_MODEL);
      const again = await fetch(`${OPENAI_BASE}/${translate ? "translations" : "transcriptions"}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: paidForm,
        signal: AbortSignal.timeout(120_000),
        cache: "no-store",
      }).catch(() => null);
      if (again?.ok) {
        text = await again.text();
      } else {
        const why = again ? describe(again.status, await again.text().catch(() => ""), again.headers) : "did not answer";
        throw new VoiceError(502, `Groq: ${firstWhy} · OpenAI: ${why}`);
      }
    } else {
      throw new VoiceError(response.status === 400 ? 400 : 502, firstWhy);
    }
  }

  /* A second opinion when the alphabet is wrong: Whisper sometimes ignores the
     preview and falls back to Arabic letters. One more pass, same audio, the
     tag pinned this time — never a translation, never a different language. */
  const first = JSON.parse(text) as { text?: string };
  if (wantsLatin && !translate && scriptOf(first.text ?? "") === "arabic") {
    const retry = await fetch(`${base}/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auth}` },
      body: build(false),
      signal: AbortSignal.timeout(120_000),
      cache: "no-store",
    }).catch(() => null);
    if (retry?.ok) {
      const again = await retry.text();
      const guess = JSON.parse(again) as { text?: string };
      if (scriptOf(guess.text ?? "") !== "arabic") {
        text = again;
        form = build(false);
      }
    }
  }

  const json = JSON.parse(text) as {
    text?: string;
    language?: string;
    duration?: number;
    segments?: { start?: number; end?: number; text?: string; no_speech_prob?: number }[];
  };
  /* The "No speech" branch of Whisper's diagram: a segment the model itself
     says is not speech is dropped before it reaches the agent. */
  const all = (json.segments ?? [])
    .filter((segment) => (segment.no_speech_prob ?? 0) < 0.6)
    .map((segment) => ({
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
    script: scriptOf(segments.length || whole ? (json.text ?? "") : ""),
    tag: form.get("language") ? String(form.get("language")) : "",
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
