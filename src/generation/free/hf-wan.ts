import { readFile } from "node:fs/promises";
import path from "node:path";

import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";
import { downloadGradioFile, gradioFileUrl, runGradio, uploadGradioFile, type GradioFileData } from "./gradio";
import { generateHdImageNow } from "./hf-image";
import { FREE_MEDIA_DIR, generateFreeImageNow } from "./pollinations";

/* Free video from Wan 2.2 (Alibaba's open video model, github.com/Wan-Video/Wan2.2):
   the 14B image-to-video model with the Lightning LoRA, FP8, on a public
   Hugging Face ZeroGPU Space. It animates a still image; without one, the
   first frame is drawn from the prompt first (FLUX on the same free GPU, or
   Pollinations when the GPU time is short). A 3-second clip asks for about
   30 seconds of the free daily GPU time it shares with FLUX and LTX.
   Server-only module. */

const SPACE = (
  process.env.FREE_WAN_SPACE_URL?.trim() || "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space"
).replace(/\/+$/, "");
const API_NAME = "generate_video";
const LABEL = "free Wan 2.2 GPU";
/* Lightning LoRA: 4 steps look almost like 6 and need a third less GPU time. */
const STEPS = Math.min(Math.max(Math.round(Number(process.env.FREE_WAN_STEPS)) || 4, 1), 8);
const MAX_PROMPT = 1500;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ANIMATE = "make this image come alive, cinematic motion, smooth natural animation";

export type WanInput = {
  prompt: string;
  enhance: boolean;
  /** seconds, 2–5 (the model makes at most 81 frames at 16 fps) */
  duration: number;
  /** size of the first frame drawn when no image is given */
  width: number;
  height: number;
  /** image to animate: an https URL or one of this server's /api/free-media/ files */
  image?: string;
};

/** Makes one clip inside the current request and returns the MP4 bytes. */
export async function generateWanVideoNow(input: WanInput): Promise<Buffer> {
  const original = input.prompt.trim().slice(0, MAX_PROMPT);
  if (!original && !input.image) throw new Error("Enter a prompt, or add an image to animate");
  const duration = Math.min(Math.max(Number(input.duration) || 3, 2), 5);

  let prompt = original || ANIMATE;
  if (original && input.enhance && geminiConfigured()) {
    prompt = await enhanceWithGemini(original, "video");
    if (prompt !== original) console.info("[free-wan] prompt", { original, enhanced: prompt });
  }

  const start = input.image ? await imageFromUrl(input.image) : await firstFrame(prompt, input.width, input.height);
  const output = await runGradio({
    space: SPACE,
    apiName: API_NAME,
    label: LABEL,
    timeoutMs: 200_000,
    /* image, prompt, steps, negative prompt (unused at guidance 1), seconds,
       guidance high/low noise, seed, random seed */
    data: [start, prompt, STEPS, "", duration, 1, 1, 42, true],
  });
  const url = gradioFileUrl(SPACE, output[0]);
  if (!url) throw new Error("the free Wan 2.2 GPU returned no video");
  return downloadGradioFile(url, LABEL);
}

/* The still image Wan animates, drawn from the prompt: FLUX when the free GPU
   has time for it, otherwise Pollinations (keyless, no GPU time). */
async function firstFrame(prompt: string, width: number, height: number): Promise<GradioFileData> {
  try {
    const image = await generateHdImageNow({ prompt, width, height, enhance: false });
    return uploadGradioFile(SPACE, image.bytes, `frame.${image.ext}`, image.contentType, LABEL);
  } catch (caught) {
    console.warn("[free-wan] FLUX first frame failed, using Pollinations", caught instanceof Error ? caught.message : caught);
  }
  /* leave the clip itself time inside the 300 s function cap */
  const bytes = await generateFreeImageNow({ prompt, width, height, enhance: false, budgetMs: 70_000 });
  return uploadGradioFile(SPACE, bytes, "frame.jpg", "image/jpeg", LABEL);
}

async function imageFromUrl(source: string): Promise<GradioFileData> {
  const image = await readSourceImage(source);
  return uploadGradioFile(SPACE, image.bytes, `start.${image.ext}`, image.type, LABEL);
}

/** Reads a start/end image given as an https URL or one of this server's
    /api/free-media/ files, for any of the free GPU Spaces. */
export async function readSourceImage(source: string): Promise<{ bytes: Buffer; type: string; ext: string }> {
  const local = /^\/api\/free-media\/([A-Za-z0-9_.-]+)$/.exec(source)?.[1];
  let bytes: Buffer;
  let type = "image/jpeg";
  if (local) {
    bytes = await readFile(path.join(FREE_MEDIA_DIR, local)).catch(() => {
      throw new Error("the image to animate is gone — pick it again");
    });
    type = /\.png$/i.test(local) ? "image/png" : /\.webp$/i.test(local) ? "image/webp" : "image/jpeg";
  } else {
    let url: URL;
    try {
      url = new URL(source);
    } catch {
      throw new Error("the image to animate has an invalid address");
    }
    if (url.protocol !== "https:") throw new Error("the image to animate must be an https link");
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" });
    if (!response.ok) throw new Error(`could not load the image to animate (${response.status})`);
    type = response.headers.get("content-type")?.split(";")[0]?.trim() || type;
    if (!type.startsWith("image/")) throw new Error("the start file is not an image");
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("the image to animate is too big (15 MB at most)");
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  return { bytes, type, ext };
}
