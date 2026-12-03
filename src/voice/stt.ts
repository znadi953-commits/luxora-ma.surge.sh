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

function isSilentWav16(bytes: Buffer): boolean {
  if (bytes.length < 100 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") return false;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    if (id === "data") {
      const start = offset + 8;
      const end = Math.min(bytes.length, start + size);
      let sumSq = 0;
      let count = 0;
      for (let p = start; p + 2 <= end; p += 16) {
        const s = bytes.readInt16LE(p) / 32768;
        sumSq += s * s;
        count++;
      }
      if (!count) return true;
      const rms = Math.sqrt(sumSq / count);
      return rms < 0.0025;
    }
    offset += 8 + size + (size % 2);
  }
  return false;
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
  if (isSilentWav16(input.bytes)) {
    return { text: "", language: "", duration: 0, segments: [], model: "silence-gate", script: "none", tag: "" };
  }
  const config = await loadConfig();
  const { key } = resolveKey(config, "groq");
  const { key: routerOpenaiKey } = resolveKey(config, "openai");
  const openaiKey = (routerOpenaiKey || process.env.OPENAI_API_KEY || "").trim();
  const { key: geminiKey } = resolveKey(config, "gemini");
  if (!key && !openaiKey && !geminiKey) {
    throw new VoiceError(
      400,
      "Speech to text runs Whisper on Groq for free — add your free Groq key in the Router (console.groq.com/keys) first, or an OpenAI key for the paid Whisper.",
    );
  }

  /* Troisième porte : Gemini écoute aussi (multimodal). Indispensable quand la
     clé Groq est refusée et que le compte OpenAI n'a pas de crédit — le micro
     du chat ne doit pas mourir avec une seule clé. */
  const viaGemini = async (): Promise<Transcript | null> => {
    if (!geminiKey || input.task === "translate") return null;
    const cleanMime = (input.type || "audio/wav").split(";")[0]!.trim() || "audio/wav";
    const langHint =
      input.language === "latin"
        ? "Write Moroccan Darija in Latin letters (like: salam, kifach, bghit), exactly as spoken."
        : input.language === "darija"
          ? "The speech is Moroccan Darija — write it in Arabic letters, exactly as spoken."
          : input.language
            ? `The speech is in language code "${input.language}" — transcribe it in that language.`
            : "Transcribe in the language actually spoken (Moroccan Darija, Arabic, French or English), keeping its usual alphabet.";
    const models = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash", "gemini-3-flash-preview"];
    for (const geminiModel of models) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": geminiKey },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      `Transcribe this audio word for word. CRITICAL RULE: If the audio contains only silence, background noise, breathing, or no intelligible human speech, output ONLY the exact token [SILENCE] and never invent words. Otherwise output ONLY the spoken words — no commentary, no quotes, no summary. ${langHint}`,
                  },
                  { inlineData: { mimeType: cleanMime, data: input.bytes.toString("base64") } },
                ],
              },
            ],
            generationConfig: { temperature: 0 },
          }),
          signal: AbortSignal.timeout(120_000),
          cache: "no-store",
        });
        if (!res.ok) continue;
        const parsed = (await res.json().catch(() => null)) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
        } | null;
        const heard = (parsed?.candidates?.[0]?.content?.parts ?? [])
          .filter((part) => part.thought !== true && typeof part.text === "string")
          .map((part) => part.text)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (!heard || /^\[?silence\]?$/i.test(heard) || isNoise(heard)) {
          return { text: "", language: "", duration: 0, segments: [], model: geminiModel, script: "none", tag: "" };
        }
        return { text: heard, language: "", duration: 0, segments: [], model: geminiModel, script: scriptOf(heard), tag: "" };
      } catch {
        continue;
      }
    }
    return null;
  };
  if (!key && !openaiKey) {
    const heard = await viaGemini();
    if (heard) return heard;
    throw new VoiceError(502, "Gemini could not transcribe this audio either — try again in a moment.");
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
    const primaryName = key ? "Groq" : "OpenAI";
    const firstWhy = describe(response.status, text, response.headers, primaryName);
    let openaiWhy = "";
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
        openaiWhy = again ? describe(again.status, await again.text().catch(() => ""), again.headers, "OpenAI") : "OpenAI: did not answer";
      }
    }
    if (!(key && openaiKey && response.status !== 400) || openaiWhy) {
      /* Dernière porte avant d'abandonner : Gemini écoute le même audio. */
      const heard = await viaGemini();
      if (heard) return heard;
      const parts = [`${primaryName}: ${firstWhy}`];
      if (openaiWhy) parts.push(openaiWhy.startsWith("OpenAI") ? openaiWhy : `OpenAI: ${openaiWhy}`);
      if (geminiKey && input.task !== "translate") parts.push("Gemini: no answer either — try again in a moment.");
      throw new VoiceError(502, parts.join(" · "));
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

function describe(status: number, body: string, headers: Headers, provider = "Groq"): string {
  let message = body.slice(0, 300);
  try {
    message = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? message;
  } catch {
    /* not JSON */
  }
  if (status === 401 || status === 403) {
    return provider === "Groq"
      ? "the key was refused — replace it in the Router (console.groq.com/keys)."
      : "the key was refused — check the OpenAI key.";
  }
  if (status === 413) return "this piece of audio is too big (25 MB at most).";
  if (status === 429) {
    const wait = Number(headers.get("retry-after"));
    return provider === "Groq"
      ? `the free Whisper limit is reached for now (about 2 hours of audio an hour, 8 a day)${wait > 0 ? ` — try again in ${Math.ceil(wait)} s` : " — try again a bit later"}.`
      : `limit or no credit on the account${wait > 0 ? ` — try again in ${Math.ceil(wait)} s` : ""}.`;
  }
  return `${provider} ${status}: ${message}`;
}
