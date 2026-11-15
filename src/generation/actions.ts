"use server";

import { cookies } from "next/headers";

import { currentUser } from "@/auth/current";
import type { Feature } from "@/billing/catalog";
import { chargeUser } from "@/billing/charge";

import { getModel, parseSettings } from "./catalog";
import {
  FREE_IMAGE_HD_ID,
  FREE_VIDEO_H3_ID,
  FREE_VIDEO_LTX2_ID,
  FREE_VIDEO_WAN_ID,
  freeDimensions,
  freeHdDimensions,
  freeVideoDimensions,
  freeWanDimensions,
} from "./catalog/free";
import type { GenerationPlane } from "./catalog/types";
import { pictureWithFallbacks } from "./free/image-chain";
import { generateH3VideoNow, generateLtx2VideoNow, soundAspect } from "./free/hf-sound";
import { generateWanVideoNow } from "./free/hf-wan";
import {
  enqueueFreeVideo,
  freeVideoStatus,
  generateFreeVideoNow,
  isFreeVideoRequestId,
} from "./free/hf-video";
import {
  enqueueFreeImage,
  freeJobStatus,
  isFreeRequestId,
} from "./free/pollinations";
import {
  type FreeKind,
  freeErrorId,
  freeResultId,
  freeResultStatus,
  isFreeErrorId,
  isFreeResultId,
  runFreeInRequest,
  storeFreeMedia,
} from "./free/results";
import {
  MissingCredentialsError,
  PLATFORM_KEY_COOKIE,
  PLATFORM_KEY_COOKIE_OPTIONS,
  decodeCredentials,
  encodeCredentials,
  parseCredentialInput,
} from "./credentials";
import { createPlatformClient } from "./platform";
import type { StatusResult } from "./platform";
import { toPlatform } from "./to-platform";

export async function savePlatformCredentials(data: unknown) {
  const { apiKey } = parseCredentialInput(data);
  const jar = await cookies();
  jar.set(PLATFORM_KEY_COOKIE, encodeCredentials(apiKey), PLATFORM_KEY_COOKIE_OPTIONS);
}

export async function clearPlatformCredentials() {
  const jar = await cookies();
  jar.set(PLATFORM_KEY_COOKIE, "", { ...PLATFORM_KEY_COOKIE_OPTIONS, maxAge: 0 });
}

export async function hasPlatformCredentials() {
  return (await readStoredCredentials()) !== null;
}

/* What a run costs: its kind (image, HD image, clip, clip with sound) + the prompt enhancer. */
function featuresFor(plane: GenerationPlane): { feature: Feature }[] {
  const model = getModel(plane.model);
  const sound = plane.model === FREE_VIDEO_LTX2_ID || plane.model === FREE_VIDEO_H3_ID;
  const feature: Feature = model.surface === "video" ? (sound ? "video_sound" : "video") : plane.model === FREE_IMAGE_HD_ID ? "image_hd" : "image";
  return plane.settings.enhancePrompt === true ? [{ feature }, { feature: "enhance" }] : [{ feature }];
}

/* A failed run as an id the gallery can read (thrown errors are hidden in production). */
function failed(message: string) {
  return { status: "queued", requestId: freeErrorId(message), statusUrl: "", cancelUrl: "" };
}

export async function submitGeneration(plane: GenerationPlane) {
  const model = getModel(plane.model);
  const parsed: GenerationPlane = {
    ...plane,
    settings: parseSettings(model, plane.settings),
  };
  /* Tokens first (given back when the run fails). */
  const user = await currentUser();
  if (!user) return failed("Your session ended — sign in again.");
  const charge = await chargeUser(user, featuresFor(parsed), `${model.surface === "video" ? "Video" : "Image"}: ${parsed.prompt.text.slice(0, 80)}`);
  if (charge instanceof Response) {
    const detail = (await charge.json().catch(() => null)) as { error?: string } | null;
    return failed(detail?.error ?? "Not enough tokens — top up on the Billing page.");
  }
  try {
    if (model.free) {
      const requestId = await submitFree(parsed);
      if (isFreeErrorId(requestId)) await charge.refund("run failed");
      return { status: "queued", requestId, statusUrl: "", cancelUrl: "" };
    }
    const { path, body } = toPlatform(parsed);
    return await createPlatformClient(await readCredentials()).submit(path, body);
  } catch (caught) {
    await charge.refund("run failed");
    throw caught;
  }
}

/* Free runs need no key. On a long-lived server the slow ones are queued and
   polled; on serverless hosts (and for the quick HD image model) the run
   happens right here and the returned id already carries the result — or the
   reason it failed, which stays readable where thrown errors would not. */
async function submitFree(plane: GenerationPlane): Promise<string> {
  const prompt = plane.prompt.text;
  const enhance = plane.settings.enhancePrompt === true;
  const aspectRatio = typeof plane.settings.aspectRatio === "string" ? plane.settings.aspectRatio : "1:1";

  if (plane.model === FREE_IMAGE_HD_ID) {
    return finishFree("image", async (name) =>
      storePicture(name, {
        prompt,
        keyless: freeDimensions(aspectRatio),
        hd: freeHdDimensions(aspectRatio),
        aspectRatio,
        preferHd: true,
        enhance,
      }),
    );
  }

  /* Wan 2.2 always runs in the request: a clip takes about a minute, well
     inside the function's time on every host. */
  if (plane.model === FREE_VIDEO_WAN_ID) {
    const image = plane.media.start?.[0]?.url;
    return finishFree("video", async (name) => {
      const bytes = await generateWanVideoNow({
        prompt,
        enhance,
        duration: Number(plane.settings.duration) || 3,
        image,
        ...freeWanDimensions(aspectRatio),
      });
      return storeFreeMedia(`${name}.mp4`, bytes, "video/mp4", prompt);
    });
  }

  /* Video with sound (LTX-2, MiniMax H3) runs in the request too: one or two
     minutes on the GPU, inside the function's time. */
  if (plane.model === FREE_VIDEO_LTX2_ID || plane.model === FREE_VIDEO_H3_ID) {
    const input = {
      prompt,
      enhance,
      duration: Number(plane.settings.duration) || 4,
      aspectRatio: soundAspect(aspectRatio),
      image: plane.media.start?.[0]?.url,
      lastImage: plane.media.end?.[0]?.url,
    };
    const run = plane.model === FREE_VIDEO_H3_ID ? generateH3VideoNow : generateLtx2VideoNow;
    return finishFree("video", async (name) => storeFreeMedia(`${name}.mp4`, await run(input), "video/mp4", prompt));
  }

  const isVideo = getModel(plane.model).surface === "video";
  const video = {
    prompt,
    enhance,
    duration: Number(plane.settings.duration) || 3,
    ...freeVideoDimensions(aspectRatio),
  };
  const image = { prompt, enhance, ...freeDimensions(aspectRatio) };

  if (!runFreeInRequest()) return isVideo ? enqueueFreeVideo(video) : enqueueFreeImage(image);
  return isVideo
    ? finishFree("video", async (name) =>
        storeFreeMedia(`${name}.mp4`, await generateFreeVideoNow(video), "video/mp4", prompt),
      )
    : finishFree("image", async (name) =>
        /* the default free picture: clean first, stamped only as a last resort (image-chain.ts) */
        storePicture(name, {
          prompt,
          keyless: freeDimensions(aspectRatio),
          hd: freeHdDimensions(aspectRatio),
          aspectRatio,
          enhance,
        }),
      );
}

/** Stores one picture from the provider chain, recording the source and any stamp on the file. */
async function storePicture(name: string, input: Parameters<typeof pictureWithFallbacks>[0] & { prompt: string }): Promise<string> {
  const picture = await pictureWithFallbacks(input);
  if (picture.provider === "pollinations") console.warn("[free] picture from the keyless source", { trail: picture.trail });
  return storeFreeMedia(`${name}.${picture.ext}`, picture.bytes, picture.contentType, input.prompt, picture.stamp ? { stamp: picture.stamp } : {});
}

async function finishFree(kind: FreeKind, run: (name: string) => Promise<string>): Promise<string> {
  const name = `free_${kind === "video" ? "v" : "h"}_${crypto.randomUUID()}`;
  try {
    return freeResultId(kind, await run(name));
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    console.warn("[free] failed", { kind, error: message });
    return freeErrorId(message);
  }
}

/** Every request in flight, answered in one round trip. Next dispatches server
    actions one at a time per client, so a poll per run would queue ahead of the
    next submit — the fan-out belongs on this side of the call, where it is
    genuinely parallel. */
export async function getGenerationStatuses(data: unknown): Promise<StatusResult[]> {
  const requestIds = parseRequestIds(data);
  /* Free runs answer from this server and need no key; only platform runs do. */
  let client: ReturnType<typeof createPlatformClient> | null = null;
  let clientError = "Missing platform key";
  if (requestIds.some((requestId) => !isFreeRequestId(requestId))) {
    try {
      client = createPlatformClient(await readCredentials());
    } catch (caught) {
      clientError = caught instanceof Error ? caught.message : String(caught);
    }
  }
  return Promise.all(
    requestIds.map(async (requestId): Promise<StatusResult> => {
      if (isFreeResultId(requestId)) return { requestId, status: freeResultStatus(requestId) };
      if (isFreeVideoRequestId(requestId)) return { requestId, status: freeVideoStatus(requestId) };
      if (isFreeRequestId(requestId)) return { requestId, status: freeJobStatus(requestId) };
      if (!client) return { requestId, error: clientError };
      try {
        return { requestId, status: await client.status(requestId) };
      } catch (caught) {
        return { requestId, error: caught instanceof Error ? caught.message : String(caught) };
      }
    }),
  );
}

async function readStoredCredentials() {
  const jar = await cookies();
  return decodeCredentials(jar.get(PLATFORM_KEY_COOKIE)?.value);
}

async function readCredentials() {
  const stored = await readStoredCredentials();
  if (!stored) throw new MissingCredentialsError();
  const baseUrl = process.env.HF_API_BASE_URL;
  if (!baseUrl) throw new Error("Missing HF_API_BASE_URL");
  return { ...stored, baseUrl };
}

function parseRequestIds(data: unknown): string[] {
  const payload = asObject(data, "Invalid status payload");
  const requestIds = payload.requestIds;
  if (!Array.isArray(requestIds) || requestIds.length === 0) {
    throw new Error("Invalid request ids");
  }
  return requestIds.map((requestId) => {
    if (typeof requestId !== "string" || !requestId) throw new Error("Invalid request id");
    return requestId;
  });
}

function asObject(data: unknown, message: string): Record<string, unknown> {
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error(message);
  return data as Record<string, unknown>;
}
