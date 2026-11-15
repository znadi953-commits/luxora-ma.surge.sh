import { cloudflareImageConfigured, generateCloudflareImageNow } from "./cloudflare-image";
import { deepaiEnabled, generateDeepAIImageNow } from "./deepai";
import { isGpuQuotaFailure } from "./gradio";
import { geminiImageConfigured, generateGeminiImageNow, isGeminiImageUnavailable } from "./gemini-image";
import { generateHdImageNow } from "./hf-image";
import { generateOpenAIImageNow, openaiImageConfigured, openaiImageStatus } from "./openai-image";
import { generateFreeImageNow, keylessStampsLogo } from "./pollinations";

/* One picture, three providers, in the order that keeps a logo out of it.
 *
 * The chain exists because of a complaint that was true: the chat's default picture came from the
 * keyless source, and the keyless source stamps `pollinations.ai` in the corner. The fix is not to
 * crop someone else's watermark — it is to reach for a clean provider first and only fall back to
 * the stamped one when nothing else can answer, saying so when it happens.
 *
 *   1. Gemini's image model, with the key this site already has  → nothing written on the picture
 *   2. FLUX.1 [schnell] on Cloudflare Workers AI, inside every account's free daily allowance
 *   3. FLUX.1 [schnell] on the public ZeroGPU Space                → nothing written on the picture
 *      (shared free GPU: a few minutes a day, the same budget the video model spends)
 *   4. Pollinations, keyless                                       → carries its logo; recorded on the
 *      file as `stamp` so the library and the chat can say so. With a free Pollinations key in
 *      POLLINATIONS_TOKEN this step is clean too, and the picture is no longer marked.
 *
 * Every step is a real attempt, not a guess: a provider is skipped only for a reason it reported —
 * no key, quota spent, model busy, or the safety filter refusing the idea. */

export type ImageProvider = "openai" | "deepai" | "gemini" | "cloudflare" | "flux" | "pollinations";

export type PictureResult = {
  bytes: Buffer;
  contentType: string;
  ext: string;
  provider: ImageProvider;
  /** set only when the picture carries the free source's logo */
  stamp?: string;
  /** what the chat should tell the person about this picture */
  note: string;
  /** providers that were tried and why they did not answer */
  trail: { provider: ImageProvider; why: string }[];
};

const say = (provider: ImageProvider): string =>
  provider === "openai"
    ? "drawn by OpenAI's image model on the key this site's owner plugged in — nothing written on the picture"
    : provider === "deepai"
      ? "drawn by DeepAI on the owner's key — nothing written on the picture"
    : provider === "pollinations"
    ? keylessStampsLogo()
      ? "the free keyless source drew this one, and it stamps its logo in the bottom-right corner — it says so instead of hiding it"
      : "drawn by the free source with this site's own free key — no logo"
    : provider === "flux"
      ? "drawn by FLUX on the free GPU — no watermark"
      : provider === "cloudflare"
        ? "drawn by FLUX on Cloudflare's free daily allowance — no watermark"
        : "drawn by Gemini's image model — no watermark";

export async function pictureWithFallbacks(input: {
  prompt: string;
  /** free-tier sizes, one pair per provider */
  keyless: { width: number; height: number };
  hd: { width: number; height: number };
  aspectRatio?: string;
  /** a person asked for the sharper picture */
  preferHd?: boolean;
  enhance?: boolean;
}): Promise<PictureResult> {
  const trail: PictureResult["trail"] = [];
  const stamp = (): { stamp?: string } => (keylessStampsLogo() ? { stamp: "pollinations" } : {});

  /* step 0 — a clean paid picture, when the key on the server has credit on it. The status call is
     what keeps a creditless key from costing a request every time: one 429 disables the step for
     half an hour, with the provider's own words kept in the trail. */
  const openai = async (): Promise<PictureResult | null> => {
    if (!openaiImageConfigured()) {
      trail.push({ provider: "openai", why: "no key on the server" });
      return null;
    }
    const state = openaiImageStatus();
    if (!state.up) {
      trail.push({ provider: "openai", why: state.why.slice(0, 160) });
      return null;
    }
    try {
      const image = await generateOpenAIImageNow({ prompt: input.prompt, ...input.hd });
      return { bytes: image.bytes, contentType: image.contentType, ext: image.ext, provider: "openai", note: say("openai"), trail };
    } catch (caught) {
      const reason = (caught as { reason?: string }).reason ?? "network";
      /* a safety refusal is about this prompt, not about the budget: it is not drawn again elsewhere */
      if (reason === "refused") throw caught;
      trail.push({ provider: "openai", why: `${reason}: ${(caught as { message?: string }).message ?? ""}`.slice(0, 160) });
      return null;
    }
  };

  /* a step that exists only when the owner's DeepAI account is Pro (it is not, today) */
  const deepai = async (): Promise<PictureResult | null> => {
    if (!deepaiEnabled()) return null;
    try {
      const image = await generateDeepAIImageNow({ prompt: input.prompt });
      return { bytes: image.bytes, contentType: image.contentType, ext: image.ext, provider: "deepai", note: say("deepai"), trail };
    } catch (caught) {
      trail.push({ provider: "deepai", why: ((caught as { message?: string }).message ?? "").slice(0, 160) });
      return null;
    }
  };

  const gemini = async (): Promise<PictureResult | null> => {
    if (!geminiImageConfigured()) {
      trail.push({ provider: "gemini", why: "no key on the server" });
      return null;
    }
    try {
      const image = await generateGeminiImageNow({ prompt: input.prompt, aspectRatio: input.aspectRatio, enhance: input.enhance ?? false });
      return { bytes: image.bytes, contentType: image.contentType, ext: image.ext, provider: "gemini", note: say("gemini"), trail };
    } catch (caught) {
      const reason = (caught as { reason?: string }).reason ?? "error";
      if (!isGeminiImageUnavailable(caught)) throw caught;
      trail.push({ provider: "gemini", why: `${reason}: ${(caught as { message?: string }).message ?? ""}`.slice(0, 160) });
      return null;
    }
  };

  const cloudflare = async (): Promise<PictureResult | null> => {
    if (!cloudflareImageConfigured()) {
      trail.push({ provider: "cloudflare", why: "no key on the server" });
      return null;
    }
    try {
      const image = await generateCloudflareImageNow({ prompt: input.prompt, ...input.hd });
      return { bytes: image.bytes, contentType: image.contentType, ext: image.ext, provider: "cloudflare", note: say("cloudflare"), trail };
    } catch (caught) {
      const reason = (caught as { reason?: string }).reason ?? "error";
      /* a refusal (safety, bad input) is not a budget problem: raise it rather than drawing
         something else in its place */
      if (reason === "refused") throw caught;
      trail.push({ provider: "cloudflare", why: `${reason}: ${(caught as { message?: string }).message ?? ""}`.slice(0, 160) });
      return null;
    }
  };

  const flux = async (): Promise<PictureResult | null> => {
    try {
      const image = await generateHdImageNow({ prompt: input.prompt, enhance: input.enhance ?? false, ...input.hd });
      return { bytes: image.bytes, contentType: image.contentType, ext: image.ext, provider: "flux", note: say("flux"), trail };
    } catch (caught) {
      if (!isGpuQuotaFailure(caught)) throw caught;
      trail.push({ provider: "flux", why: "the shared free GPU is spent for today" });
      return null;
    }
  };

  const keyless = async (): Promise<PictureResult> => {
    const bytes = await generateFreeImageNow({ prompt: input.prompt, enhance: input.enhance ?? false, ...input.keyless });
    return { bytes, contentType: "image/jpeg", ext: "jpg", provider: "pollinations", note: say("pollinations"), trail, ...stamp() };
  };

  /* "hd": the sharp model first, then the clean Gemini picture, then whatever can answer */
  if (input.preferHd) {
    for (const attempt of [openai, deepai, cloudflare, flux, gemini]) {
      const done = await attempt();
      if (done) return done;
    }
    return keyless();
  }
  /* the ordinary request: a clean picture first, always */
  for (const attempt of [openai, deepai, gemini, cloudflare, flux]) {
    const done = await attempt();
    if (done) return done;
  }
  return keyless();
}
