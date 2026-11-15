import { freeImage, freeImageHd, freeVideo, freeVideoLtx2, freeVideoWan } from "./free";
import { parseSettings } from "./parse-settings";
import type { ModelEntry, Surface } from "./types";

/* Only models that work for free, tested. The paid platform models (Soul, Seedance, Kling,
   Wan 3, FLUX 2 Pro, Ideogram, Recraft…) need a paid API key and credits, so they are no
   longer offered, and MiniMax H3 with sound is left out: it needs two GPU Spaces and more
   free GPU time than a free account has left after a couple of clips. */
export const MODELS: readonly ModelEntry[] = [
  freeImage,
  freeImageHd,
  /* first video model = the one the Video tab opens on */
  freeVideoWan,
  freeVideoLtx2,
  freeVideo,
];

export function getModel(id: string): ModelEntry {
  const model = MODELS.find((entry) => entry.id === id);
  if (!model) throw new Error(`Unknown model: ${id}`);
  return model;
}

/** The model, or the first one of the surface when the id is no longer offered (an old saved choice). */
export function modelOrDefault(id: string, surface?: Surface): ModelEntry {
  return MODELS.find((entry) => entry.id === id) ?? MODELS.find((entry) => entry.surface === surface) ?? MODELS[0]!;
}

export type { GenerationPlane, MediaItem, MediaRole, ModelEntry, PlatformPaths, Surface } from "./types";
export { parseSettings };
