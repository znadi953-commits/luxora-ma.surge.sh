import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";
import { downloadGradioFile, gradioChoices, gradioFileUrl, runGradio, uploadGradioFile, type GradioFileData } from "./gradio";
import { readSourceImage } from "./hf-wan";

/* Free video WITH SOUND, on public Hugging Face ZeroGPU Spaces:

   - LTX-2 (Lightricks, github.com/Lightricks/LTX-2): the official LTX-2.3
     distilled Space first — it asks for a flat 75 s of GPU time — and the
     official LTX-2.5 Space when 2.3 fails for another reason (it asks for at
     least 2 minutes: an "xlarge" GPU counts double).
   - MiniMax H3 (github.com/MiniMax-AI/MiniMax-H3, open weights): the 4-step
     FlashGen Space, text or first/last frame to video with stereo sound and
     speech in 11 languages, Arabic among them. About 2 minutes of GPU time.

   Both write the soundtrack (ambience, effects, music, spoken lines) together
   with the picture. They share the free daily GPU time with Wan, FLUX and the
   voice tools: a free Hugging Face account gets 5 minutes and only a few runs
   a day, so this is one or two clips a day. Server-only module. */

const LTX23 = (process.env.FREE_LTX23_SPACE_URL?.trim() || "https://lightricks-ltx-2-3.hf.space").replace(/\/+$/, "");
const LTX25 = (process.env.FREE_LTX25_SPACE_URL?.trim() || "https://lightricks-ltx-2-5.hf.space").replace(/\/+$/, "");
const H3 = (process.env.FREE_H3_SPACE_URL?.trim() || "https://hugging-apps-minimax-h3-flashgen-4step.hf.space").replace(
  /\/+$/,
  "",
);
const LTX_LABEL = "free LTX-2 GPU";
const H3_LABEL = "free MiniMax H3 GPU";
const MAX_PROMPT = 1500;
const BUDGET_MS = 270_000;
const ANIMATE = "the scene comes alive with natural motion, cinematic camera movement and its real ambient sound";

export type SoundAspect = "16:9" | "9:16" | "1:1";

export type SoundVideoInput = {
  prompt: string;
  enhance: boolean;
  /** seconds, 2–6 */
  duration: number;
  aspectRatio: SoundAspect;
  /** first frame: an https URL or one of this server's /api/free-media/ files */
  image?: string;
  /** last frame (MiniMax H3 only) */
  lastImage?: string;
};

/* Sides are multiples of 64 for LTX's two-stage pipeline. */
const LTX_SIZES: Record<SoundAspect, { width: number; height: number }> = {
  "16:9": { width: 1024, height: 576 },
  "9:16": { width: 576, height: 1024 },
  "1:1": { width: 768, height: 768 },
};
/* The "fast" canvases of the H3 Space (fewest tokens, least GPU time). */
const H3_CANVAS: Record<SoundAspect, string> = { "16:9": "960x544", "9:16": "544x960", "1:1": "544x544" };

export function soundAspect(value: unknown): SoundAspect {
  return value === "9:16" || value === "1:1" ? value : "16:9";
}

async function preparePrompt(input: SoundVideoInput, tag: string): Promise<string> {
  const original = input.prompt.trim().slice(0, MAX_PROMPT);
  if (!original && !input.image) throw new Error("Enter a prompt, or add an image to animate");
  if (!original) return ANIMATE;
  if (!input.enhance || !geminiConfigured()) return original;
  const enhanced = await enhanceWithGemini(original, "sound");
  if (enhanced !== original) console.info(`[${tag}] prompt`, { original, enhanced });
  return enhanced;
}

async function upload(space: string, source: string | undefined, label: string, name: string): Promise<GradioFileData | null> {
  if (!source) return null;
  const image = await readSourceImage(source);
  return uploadGradioFile(space, image.bytes, `${name}.${image.ext}`, image.type, label);
}

/** One LTX-2 clip with its soundtrack, made inside the current request. */
export async function generateLtx2VideoNow(input: SoundVideoInput): Promise<Buffer> {
  const started = Date.now();
  const prompt = await preparePrompt(input, "free-ltx2");
  const duration = clampSeconds(input.duration);
  const { width, height } = LTX_SIZES[input.aspectRatio] ?? LTX_SIZES["16:9"];

  let firstError: unknown;
  try {
    const image = await upload(LTX23, input.image, LTX_LABEL, "start");
    /* image, prompt, seconds, Space's own enhancer (ours already ran), seed,
       random seed, height, width */
    const output = await runGradio({
      space: LTX23,
      apiName: "generate_video",
      label: LTX_LABEL,
      timeoutMs: 200_000,
      data: [image, prompt, duration, false, 42, true, height, width],
    });
    return await downloadVideo(LTX23, output[0], LTX_LABEL);
  } catch (caught) {
    firstError = caught;
    const message = caught instanceof Error ? caught.message : String(caught);
    /* the daily GPU time is per account: the other Space cannot help then */
    if (isQuotaMessage(message) || Date.now() - started > BUDGET_MS - 150_000) throw caught;
    console.warn("[free-ltx2] LTX-2.3 failed, trying LTX-2.5", message);
  }

  try {
    const image = await upload(LTX25, input.image, LTX_LABEL, "start");
    /* prompt, image, height, width, seconds, seed, decoder, auto length,
       random seed, Space's own enhancer */
    const output = await runGradio({
      space: LTX25,
      apiName: "run",
      label: LTX_LABEL,
      timeoutMs: Math.max(60_000, BUDGET_MS - (Date.now() - started)),
      data: [prompt, image, height, width, Math.min(duration, 5), 42, "conv", false, true, false],
    });
    return await downloadVideo(LTX25, output[0], LTX_LABEL);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    /* the quota answer is the useful one; otherwise report the first Space */
    throw isQuotaMessage(message) ? caught : firstError;
  }
}

/** One MiniMax H3 clip with its soundtrack, made inside the current request. */
export async function generateH3VideoNow(input: SoundVideoInput): Promise<Buffer> {
  const prompt = await preparePrompt(input, "free-h3");
  const duration = clampSeconds(input.duration);
  const wanted = H3_CANVAS[input.aspectRatio] ?? H3_CANVAS["16:9"];
  /* the dropdown's exact label, e.g. "544x960 · 9:16 fast" */
  const choices = (await gradioChoices(H3, "generate", H3_LABEL).catch(() => []))[3] ?? [];
  const canvas = choices.find((choice) => choice.startsWith(wanted)) ?? choices[0] ?? `${wanted} · ${input.aspectRatio} fast`;
  const [first, last] = await Promise.all([
    upload(H3, input.image, H3_LABEL, "first"),
    upload(H3, input.lastImage, H3_LABEL, "last"),
  ]);
  /* prompt, first frame, last frame, canvas, seconds, seed, Space's own
     enhancer (ours already ran) */
  const output = await runGradio({
    space: H3,
    apiName: "generate",
    label: H3_LABEL,
    timeoutMs: 240_000,
    data: [prompt, first, last, canvas, duration, Math.floor(Math.random() * 2_000_000_000), false],
  });
  return downloadVideo(H3, output[0], H3_LABEL);
}

function clampSeconds(value: number): number {
  return Math.min(Math.max(Math.round(Number(value) || 4), 2), 6);
}

async function downloadVideo(space: string, value: unknown, label: string): Promise<Buffer> {
  const url = gradioFileUrl(space, value);
  if (!url) throw new Error(`the ${label} returned no video — try another prompt`);
  return downloadGradioFile(url, label);
}

function isQuotaMessage(message: string): boolean {
  return /GPU (time|runs?) (is |are )?used up|quota|runs limit/i.test(message);
}
