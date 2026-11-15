import https from "node:https";

import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";

/* The clean picture path: Gemini's own image models, with the key this site already has.
 *
 * The complaint that started this was exact: "I ask the chat for a photo and it gives me one with a
 * logo". It did, because the default free image model is Pollinations' keyless endpoint, and on the
 * anonymous tier that endpoint stamps `pollinations.ai` in the corner — `nologo=true` is ignored and
 * the legacy watermark parameters were removed from their API in June 2026, so there is no honest
 * setting that turns it off without an account.
 *
 * What this site does have is a Gemini key, configured for prompt rewriting. The same key reaches
 * Gemini's image models, which return a plain PNG/JPEG with nothing written on it. So the order of
 * providers becomes: a clean picture first, a stamped picture only when nothing else answers — and
 * when that happens, the chat says so instead of handing over a logo and staying quiet.
 *
 * Server-only. No SDK: one POST, parsed for inline image data. */

const KEY = () => (process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "");
const BASE = process.env.GEMINI_API_BASE?.trim() || "https://generativelanguage.googleapis.com/v1beta";

/* Gemini's image models, newest first. Each has its own free daily quota; when one refuses for a
   reason that is about that model (404, quota, busy), the next one is tried. */
const MODELS = [
  process.env.GEMINI_IMAGE_MODEL?.trim(),
  "gemini-2.5-flash-image",
  "gemini-2.5-flash-image-preview",
  "gemini-3-pro-image-preview",
].filter((model): model is string => Boolean(model));

const TIMEOUT_MS = 90_000;

export type GeminiImage = { bytes: Buffer; contentType: string; ext: string; model: string };

export type GeminiImageError = {
  reason: "no-key" | "quota" | "refused" | "busy" | "blocked";
  message: string;
  /** what each model said, so a failure can be read instead of guessed at */
  trail?: { model: string; status: number; said: string }[];
};

export function geminiImageConfigured(): boolean {
  return Boolean(KEY());
}

/** True when the failure means "this provider is out of budget right now", so a fallback is right. */
export function isGeminiImageUnavailable(error: unknown): boolean {
  const reason = (error as GeminiImageError | undefined)?.reason;
  return reason === "no-key" || reason === "quota" || reason === "busy" || reason === "refused";
}

function fail(reason: GeminiImageError["reason"], message: string, trail?: GeminiImageError["trail"]): GeminiImageError {
  return { reason, message, trail };
}

/** One request, one picture. Throws a GeminiImageError-shaped object, never a raw HTTP dump. */
export async function generateGeminiImageNow(input: {
  prompt: string;
  aspectRatio?: string;
  enhance?: boolean;
}): Promise<GeminiImage> {
  const key = KEY();
  if (!key) throw fail("no-key", "no Gemini key is configured on the server");
  const original = input.prompt.trim().slice(0, 1500);
  if (!original) throw fail("refused", "empty prompt");
  const prompt = input.enhance && geminiConfigured() ? await enhanceWithGemini(original, "image") : original;
  const aspect = (input.aspectRatio ?? "1:1").trim();

  let lastError: GeminiImageError = fail("refused", "no image model answered");
  const trail: NonNullable<GeminiImageError["trail"]> = [];
  for (const model of MODELS) {
    const body = JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], ...(aspect !== "1:1" ? { imageConfig: { aspectRatio: aspect } } : {}) },
    });
    let answer: { status: number; text: string };
    try {
      answer = await post(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, body, key);
    } catch (caught) {
      lastError = fail("busy", caught instanceof Error ? caught.message : String(caught), trail);
      continue;
    }
    if (answer.status !== 200) trail.push({ model, status: answer.status, said: answer.text.slice(0, 300) });
    if (answer.status === 429) {
      lastError = fail("quota", `${model} is over its free quota for today`, trail);
      continue;
    }
    if (answer.status === 503 || answer.status === 500) {
      lastError = fail("busy", `${model} is busy`, trail);
      continue;
    }
    if (answer.status === 404 || answer.status === 400) {
      lastError = fail("refused", `${model} answered ${answer.status}: ${answer.text.slice(0, 160)}`, trail);
      continue;
    }
    if (answer.status !== 200) {
      lastError = fail("refused", `${model} answered ${answer.status}: ${answer.text.slice(0, 160)}`, trail);
      continue;
    }
    const parsed = parseInlineImage(answer.text);
    if (parsed.blocked) {
      lastError = fail("blocked", `the picture was refused by the safety filter (${parsed.blocked})`, trail);
      continue;
    }
    if (!parsed.image) {
      lastError = fail("refused", `${model} returned no image data`, trail);
      continue;
    }
    const type = imageType(parsed.image);
    return { bytes: parsed.image, contentType: type.contentType, ext: type.ext, model };
  }
  throw lastError;
}

function parseInlineImage(text: string): { image?: Buffer; blocked?: string } {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return {};
  }
  const root = payload as {
    candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string }; text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (root.promptFeedback?.blockReason) return { blocked: root.promptFeedback.blockReason };
  const candidate = root.candidates?.[0];
  if (!candidate) return { blocked: root.promptFeedback?.blockReason };
  for (const part of candidate.content?.parts ?? []) {
    if (part.inlineData?.data) {
      const bytes = Buffer.from(part.inlineData.data, "base64");
      if (bytes.length > 1_000) return { image: bytes };
    }
  }
  if (candidate.finishReason && !["STOP", "MAX_TOKENS"].includes(candidate.finishReason)) return { blocked: candidate.finishReason };
  return {};
}

function imageType(bytes: Buffer): { contentType: string; ext: string } {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { contentType: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && bytes.subarray(1, 4).toString("latin1") === "PNG") return { contentType: "image/png", ext: "png" };
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF") return { contentType: "image/webp", ext: "webp" };
  return { contentType: "image/png", ext: "png" };
}

function post(path: string, payload: string, key: string): Promise<{ status: number; text: string }> {
  const url = new URL(path);
  return new Promise((resolve, reject) => {
    const request = https.request(
      {
        hostname: url.hostname,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key, "content-length": Buffer.byteLength(payload) },
        timeout: TIMEOUT_MS,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () => resolve({ status: response.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    request.on("timeout", () => {
      request.destroy(new Error("Gemini image request timed out"));
    });
    request.on("error", reject);
    request.write(payload);
    request.end();
  });
}
