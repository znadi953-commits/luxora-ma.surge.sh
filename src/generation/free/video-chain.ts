import { freeWanDimensions } from "../catalog/free";
import { generateCogVideoNow } from "./cogvideo";
import { isGpuQuotaFailure } from "./gradio";
import { generateFreeVideoNow } from "./hf-video";
import { generateLtx2VideoNow, soundAspect } from "./hf-sound";
import { generateWanVideoNow } from "./hf-wan";

/* One clip, four free sources, each its own space and its own model.
 *
 * The complaint was "the GPU is spent, so I get no video". True — the free GPU minutes belong to an
 * account, and they run out. But a clip can come from more than one place: LTX-Video distilled on
 * Lightricks' space, Wan 2.2 on its own space, CogVideoX-2B on a third, and LTX-2 with a soundtrack
 * when the person asked for sound. They do not fail at the same moment, and they are not all the
 * same model, so the chain tries each one and keeps the reason a source gave before moving on.
 *
 * What it is not: a promise. Three of the four run on ZeroGPU, whose minutes are shared per
 * account, so a spent budget refuses all of them until it resets — and then the chain is what makes
 * the next request work without anyone touching the code. The refusal is reported with the time the
 * budget comes back, plus the GPU-free way to a real MP4 in the browser. */

export type VideoProvider = "ltx" | "wan" | "cogvideo" | "ltx2";

export type ClipResult = {
  bytes: Buffer;
  provider: VideoProvider;
  /** what drew it, in words for the person */
  note: string;
  /** every source that was tried before this one answered */
  trail: { provider: VideoProvider; why: string }[];
};

const say = (provider: VideoProvider): string => {
  switch (provider) {
    case "ltx":
      return "made on the free GPU by LTX-Video (distilled)";
    case "wan":
      return "made on the free GPU by Wan 2.2";
    case "cogvideo":
      return "made on the free GPU by CogVideoX-2B";
    default:
      return "made on the free GPU by LTX-2, with a soundtrack";
  }
};

export async function clipWithFallbacks(input: {
  prompt: string;
  ratio: string;
  sound?: boolean;
  /** 3–4 s, whatever the model calls it */
  duration?: number;
}): Promise<ClipResult> {
  const duration = input.duration ?? (input.sound ? 4 : 3);
  const trail: ClipResult["trail"] = [];
  const budget = "the free GPU minutes for this account are spent";

  const ltx = async (): Promise<ClipResult | null> => {
    try {
      const bytes = await generateFreeVideoNow({
        prompt: input.prompt,
        enhance: false,
        duration,
        ...freeWanDimensions(input.ratio),
      });
      return { bytes, provider: "ltx", note: say("ltx"), trail };
    } catch (caught) {
      if (!isGpuQuotaFailure(caught)) throw caught;
      trail.push({ provider: "ltx", why: budget });
      return null;
    }
  };

  const wan = async (): Promise<ClipResult | null> => {
    try {
      const bytes = await generateWanVideoNow({ prompt: input.prompt, enhance: false, duration, ...freeWanDimensions(input.ratio) });
      return { bytes, provider: "wan", note: say("wan"), trail };
    } catch (caught) {
      if (!isGpuQuotaFailure(caught)) throw caught;
      trail.push({ provider: "wan", why: budget });
      return null;
    }
  };

  const cogvideo = async (): Promise<ClipResult | null> => {
    try {
      const { bytes } = await generateCogVideoNow({ prompt: input.prompt });
      return { bytes, provider: "cogvideo", note: say("cogvideo"), trail };
    } catch (caught) {
      if (!isGpuQuotaFailure(caught)) throw caught;
      trail.push({ provider: "cogvideo", why: budget });
      return null;
    }
  };

  const ltx2 = async (): Promise<ClipResult | null> => {
    try {
      const bytes = await generateLtx2VideoNow({ prompt: input.prompt, enhance: false, duration, aspectRatio: soundAspect(input.ratio) });
      return { bytes, provider: "ltx2", note: say("ltx2"), trail };
    } catch (caught) {
      if (!isGpuQuotaFailure(caught)) throw caught;
      trail.push({ provider: "ltx2", why: budget });
      return null;
    }
  };

  /* one at a time, in the order that is most likely to answer quickly; nothing is skipped for a
     reason a source did not report itself */
  for (const attempt of input.sound ? [ltx2, ltx, wan, cogvideo] : [ltx, wan, cogvideo]) {
    const done = await attempt();
    if (done) return done;
  }
  throw new VideoBudgetSpent(trail);
}

/** every free source refused for the same reason: the account's GPU minutes are gone */
export class VideoBudgetSpent extends Error {
  constructor(readonly trail: { provider: VideoProvider; why: string }[]) {
    super("every free video source is out of GPU minutes");
    this.name = "VideoBudgetSpent";
  }
}

export function isVideoBudgetSpent(caught: unknown): caught is VideoBudgetSpent {
  return caught instanceof VideoBudgetSpent || isGpuQuotaFailure(caught);
}
