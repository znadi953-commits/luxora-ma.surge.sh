import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";
import { downloadGradioFile, gradioFileUrl, runGradio } from "./gradio";

/* Free HD images from FLUX.1 [schnell] (Black Forest Labs) on its public
   Hugging Face ZeroGPU Space. Much sharper than the keyless Pollinations
   model and without a watermark, but every image spends a few seconds of the
   same free daily GPU time as the free video model. A run takes seconds, so
   it always happens inside the request. Server-only module. */

const SPACE = (
  process.env.FREE_HD_IMAGE_SPACE_URL?.trim() || "https://black-forest-labs-flux-1-schnell.hf.space"
).replace(/\/+$/, "");
const API_NAME = "infer";
const LABEL = "free HD image GPU";
const STEPS = 4;
const MAX_PROMPT = 1500;

export type HdImage = { bytes: Buffer; contentType: string; ext: string };

export async function generateHdImageNow(input: {
  prompt: string;
  width: number;
  height: number;
  enhance: boolean;
}): Promise<HdImage> {
  const original = input.prompt.trim().slice(0, MAX_PROMPT);
  if (!original) throw new Error("Enter a prompt");
  const prompt = input.enhance && geminiConfigured() ? await enhanceWithGemini(original, "image") : original;
  if (prompt !== original) console.info("[free-hd] prompt", { original, enhanced: prompt });

  const output = await runGradio({
    space: SPACE,
    apiName: API_NAME,
    label: LABEL,
    timeoutMs: 200_000,
    /* prompt, seed, randomize seed, width, height, steps */
    data: [prompt, 0, true, input.width, input.height, STEPS],
  });
  const url = gradioFileUrl(SPACE, output[0]);
  if (!url) throw new Error("the free HD image GPU returned no image");
  const bytes = await downloadGradioFile(url, LABEL);
  return { bytes, ...imageType(bytes) };
}

function imageType(bytes: Buffer): { contentType: string; ext: string } {
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") {
    return { contentType: "image/webp", ext: "webp" };
  }
  if (bytes[0] === 0x89 && bytes.subarray(1, 4).toString("latin1") === "PNG") {
    return { contentType: "image/png", ext: "png" };
  }
  return { contentType: "image/jpeg", ext: "jpg" };
}
