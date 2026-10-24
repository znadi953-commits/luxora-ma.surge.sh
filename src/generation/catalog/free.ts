import type { ModelEntry } from "./types";

/* Free image model — Pollinations' keyless endpoint. No account, no key, no
   payment; the server queues jobs to respect its free limit (see
   src/generation/free/pollinations.ts). Sizes stay inside the free tier's
   pixel budget (768 × 768) so nothing is rescaled on the way back. */

const FREE_SIZES = {
  "1:1": [768, 768],
  "4:3": [888, 664],
  "3:4": [664, 888],
  "16:9": [1024, 576],
  "9:16": [576, 1024],
  "3:2": [936, 624],
  "2:3": [624, 936],
} as const satisfies Record<string, readonly [number, number]>;

type FreeAspect = keyof typeof FREE_SIZES;

const FREE_ASPECT = Object.keys(FREE_SIZES) as FreeAspect[];

export const FREE_IMAGE_ID = "free-image";

export const freeImage: ModelEntry = {
  id: FREE_IMAGE_ID,
  surface: "image",
  label: "Free Image · Pollinations",
  roles: {},
  settings: {
    aspectRatio: { type: "enum", values: FREE_ASPECT, default: "1:1" },
    /* On by default: the server rewrites the idea into a detailed English
       prompt, so it can be written in Darija, Arabic or French. */
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};

export function freeDimensions(aspectRatio: unknown): { width: number; height: number } {
  const [width, height] = FREE_SIZES[aspectRatio as FreeAspect] ?? FREE_SIZES["1:1"];
  return { width, height };
}

/* Free HD image model — FLUX.1 [schnell] on a public Hugging Face ZeroGPU
   Space (see src/generation/free/hf-image.ts). Around one megapixel, every
   side a multiple of 32; each image spends a few seconds of the free daily
   GPU time it shares with the free video model. */

const FREE_HD_SIZES = {
  "1:1": [1024, 1024],
  "4:3": [1152, 864],
  "3:4": [864, 1152],
  "16:9": [1344, 768],
  "9:16": [768, 1344],
  "3:2": [1216, 832],
  "2:3": [832, 1216],
} as const satisfies Record<string, readonly [number, number]>;

type FreeHdAspect = keyof typeof FREE_HD_SIZES;

export const FREE_IMAGE_HD_ID = "free-image-hd";

export const freeImageHd: ModelEntry = {
  id: FREE_IMAGE_HD_ID,
  surface: "image",
  label: "Free Image HD · FLUX (Hugging Face)",
  roles: {},
  settings: {
    aspectRatio: { type: "enum", values: Object.keys(FREE_HD_SIZES) as FreeHdAspect[], default: "1:1" },
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};

export function freeHdDimensions(aspectRatio: unknown): { width: number; height: number } {
  const [width, height] = FREE_HD_SIZES[aspectRatio as FreeHdAspect] ?? FREE_HD_SIZES["1:1"];
  return { width, height };
}

/* Free video model — LTX-Video (distilled) on a public Hugging Face ZeroGPU
   Space. Sizes are multiples of 32 and kept modest so the free daily GPU time
   (5 minutes with a free Hugging Face token) covers several clips. */

const FREE_VIDEO_SIZES = {
  "16:9": [768, 448],
  "9:16": [448, 768],
  "1:1": [576, 576],
} as const satisfies Record<string, readonly [number, number]>;

type FreeVideoAspect = keyof typeof FREE_VIDEO_SIZES;

export const FREE_VIDEO_ID = "free-video";

export const freeVideo: ModelEntry = {
  id: FREE_VIDEO_ID,
  surface: "video",
  label: "Free Video · LTX (Hugging Face)",
  roles: {},
  settings: {
    aspectRatio: {
      type: "enum",
      values: Object.keys(FREE_VIDEO_SIZES) as FreeVideoAspect[],
      default: "16:9",
    },
    duration: { type: "range", min: 2, max: 6, default: 3 },
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};

export function freeVideoDimensions(aspectRatio: unknown): { width: number; height: number } {
  const [width, height] = FREE_VIDEO_SIZES[aspectRatio as FreeVideoAspect] ?? FREE_VIDEO_SIZES["16:9"];
  return { width, height };
}

/* Free video model — Wan 2.2 14B image-to-video (Lightning, FP8) on a public
   Hugging Face ZeroGPU Space (see src/generation/free/hf-wan.ts). It animates
   the start image; without one it draws the first frame from the prompt at
   these sizes, which the Space keeps (at most 832 px a side). */

const FREE_WAN_SIZES = {
  "16:9": [832, 480],
  "9:16": [480, 832],
  "1:1": [640, 640],
} as const satisfies Record<string, readonly [number, number]>;

type FreeWanAspect = keyof typeof FREE_WAN_SIZES;

export const FREE_VIDEO_WAN_ID = "free-video-wan";

export const freeVideoWan: ModelEntry = {
  id: FREE_VIDEO_WAN_ID,
  surface: "video",
  label: "Free Video · Wan 2.2 (Hugging Face)",
  roles: { start: 1 },
  settings: {
    aspectRatio: { type: "enum", values: Object.keys(FREE_WAN_SIZES) as FreeWanAspect[], default: "16:9" },
    duration: { type: "range", min: 2, max: 5, default: 3 },
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};

export function freeWanDimensions(aspectRatio: unknown): { width: number; height: number } {
  const [width, height] = FREE_WAN_SIZES[aspectRatio as FreeWanAspect] ?? FREE_WAN_SIZES["16:9"];
  return { width, height };
}

/* Free video WITH SOUND — LTX-2 (2.3 distilled, 2.5 as a backup) and MiniMax H3
   (4-step FlashGen) on public Hugging Face ZeroGPU Spaces (see
   src/generation/free/hf-sound.ts). Text to video, or from a first frame (and
   a last frame for H3); the soundtrack — ambience, effects, music, spoken
   lines — comes out with the picture. Each clip takes about 1–2 minutes of the
   free daily GPU time, so these are for the clips that matter. */

const SOUND_ASPECTS = ["16:9", "9:16", "1:1"] as const;

export const FREE_VIDEO_LTX2_ID = "free-video-ltx2";

export const freeVideoLtx2: ModelEntry = {
  id: FREE_VIDEO_LTX2_ID,
  surface: "video",
  label: "Free Video + Sound · LTX-2 (Hugging Face)",
  roles: { start: 1 },
  settings: {
    aspectRatio: { type: "enum", values: SOUND_ASPECTS, default: "9:16" },
    duration: { type: "range", min: 2, max: 6, default: 4 },
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};

export const FREE_VIDEO_H3_ID = "free-video-h3";

export const freeVideoH3: ModelEntry = {
  id: FREE_VIDEO_H3_ID,
  surface: "video",
  label: "Free Video + Sound · MiniMax H3 (Hugging Face)",
  roles: { start: 1, end: 1 },
  settings: {
    aspectRatio: { type: "enum", values: SOUND_ASPECTS, default: "9:16" },
    duration: { type: "range", min: 2, max: 6, default: 4 },
    enhancePrompt: { type: "boolean", default: true },
  },
  free: true,
};
