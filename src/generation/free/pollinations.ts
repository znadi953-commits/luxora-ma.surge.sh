import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import https from "node:https";
import path from "node:path";

import type { GenerationStatus } from "../platform";
import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";

/* Free image generation through Pollinations' keyless endpoint — no account,
   no key, no payment. The free tier allows one image every 45 seconds per IP
   and answers 402 FREE_LIMIT otherwise, so jobs run one at a time from a
   queue. Finished images are stored on this server and served from
   /api/free-media: loading them from the free endpoint would count every
   gallery view against the same per-IP limit. Server-only module. */

const ENDPOINT = "https://image.pollinations.ai/prompt/";

/* Pollinations documents one honest difference between its two tiers: with a key of your own
   (free to create) every model is available and nothing is written on the picture; unsigned,
   the picture carries their logo in the corner. `nologo=true` does not change that on the
   unsigned tier — measured, not assumed. So the site reads a free key when the owner has put one
   in POLLINATIONS_TOKEN. Without it nothing breaks: the picture still comes back, and the caller
   is told it is stamped. */
const POLLINATIONS_TOKEN = process.env.POLLINATIONS_TOKEN?.trim() ?? "";

/** true when the picture this module returns will carry the free source's logo */
export function keylessStampsLogo(): boolean {
  return POLLINATIONS_TOKEN === "";
}
const GAP_MS = 46_000;
const MAX_PENDING = 12;
const MAX_ATTEMPTS = 6;
const REQUEST_TIMEOUT_MS = 120_000;
const MAX_PROMPT = 1500;
const JOB_ID = /^free_[0-9a-f-]{36}$/;

export const FREE_MEDIA_DIR =
  process.env.FREE_MEDIA_DIR?.trim() || path.join(process.cwd(), ".free-media");

type FreeJob = {
  id: string;
  prompt: string;
  width: number;
  height: number;
  enhance: boolean;
  seed: number;
  status: "queued" | "in_progress" | "completed" | "failed";
  error?: string;
};

type FreeState = {
  jobs: Map<string, FreeJob>;
  queue: string[];
  running: boolean;
  nextAt: number;
};

/* One queue per server process, even if the bundler loads this module twice
   (server actions and route handlers) or dev reloads it. */
const globalStore = globalThis as typeof globalThis & { __ohfFreeImages?: FreeState };
const state: FreeState = (globalStore.__ohfFreeImages ??= {
  jobs: new Map(),
  queue: [],
  running: false,
  nextAt: 0,
});

export function isFreeRequestId(requestId: string): boolean {
  return requestId.startsWith("free_");
}

export function freeMediaFile(requestId: string): string | null {
  return JOB_ID.test(requestId) ? path.join(FREE_MEDIA_DIR, `${requestId}.jpg`) : null;
}

export function enqueueFreeImage(input: {
  prompt: string;
  width: number;
  height: number;
  enhance: boolean;
}): string {
  const prompt = input.prompt.trim().slice(0, MAX_PROMPT);
  if (!prompt) throw new Error("Enter a prompt");
  if (state.queue.length >= MAX_PENDING) {
    throw new Error("The free queue is full — wait for the images in progress to finish");
  }
  const id = `free_${randomUUID()}`;
  state.jobs.set(id, {
    id,
    prompt,
    width: input.width,
    height: input.height,
    enhance: input.enhance,
    seed: Math.floor(Math.random() * 2_147_483_647),
    status: "queued",
  });
  state.queue.push(id);
  void pump();
  return id;
}

/** Generates one image inside the current request (serverless hosts, where no
    memory survives between calls) and returns the JPEG bytes. Retries on the
    free limit stop early enough to answer before the function's 300 s cap. */
export async function generateFreeImageNow(input: {
  prompt: string;
  width: number;
  height: number;
  enhance: boolean;
  /** give up after this long (default 230 s, inside the 300 s function cap) */
  budgetMs?: number;
}): Promise<Buffer> {
  const prompt = input.prompt.trim().slice(0, MAX_PROMPT);
  if (!prompt) throw new Error("Enter a prompt");
  return generate(
    {
      id: `free_${randomUUID()}`,
      prompt,
      width: input.width,
      height: input.height,
      enhance: input.enhance,
      seed: Math.floor(Math.random() * 2_147_483_647),
      status: "in_progress",
    },
    Date.now() + (input.budgetMs ?? 230_000),
  );
}

export function freeJobStatus(requestId: string): GenerationStatus {
  const url = `/api/free-media/${requestId}.jpg`;
  const job = state.jobs.get(requestId);
  if (!job) {
    const file = freeMediaFile(requestId);
    return file && existsSync(file)
      ? { status: "completed", requestId, images: [{ url }] }
      : {
          status: "failed",
          requestId,
          error: "this free image was lost when the server restarted — generate it again",
        };
  }
  if (job.status === "completed") return { status: "completed", requestId, images: [{ url }] };
  if (job.status === "failed") return { status: "failed", requestId, error: job.error };
  return { status: job.status, requestId };
}

async function pump(): Promise<void> {
  if (state.running) return;
  state.running = true;
  try {
    for (let id = state.queue.shift(); id; id = state.queue.shift()) {
      const job = state.jobs.get(id);
      if (!job) continue;
      job.status = "in_progress";
      try {
        const bytes = await generate(job);
        await mkdir(FREE_MEDIA_DIR, { recursive: true });
        await writeFile(freeMediaFile(id)!, bytes);
        job.status = "completed";
      } catch (caught) {
        job.status = "failed";
        job.error = caught instanceof Error ? caught.message : String(caught);
      }
    }
  } finally {
    state.running = false;
  }
}

async function generate(job: FreeJob, deadline = Number.POSITIVE_INFINITY): Promise<Buffer> {
  /* "Enhance prompt": Gemini rewrites the idea (any language) into a detailed
     English prompt when a key is configured; otherwise Pollinations' own
     enhancer is asked to do it. */
  const useGemini = job.enhance && geminiConfigured();
  const prompt = useGemini ? await enhanceWithGemini(job.prompt) : job.prompt;
  if (useGemini) console.info("[free] prompt", { original: job.prompt, enhanced: prompt });
  const query = new URLSearchParams({
    width: String(job.width),
    height: String(job.height),
    seed: String(job.seed),
    nologo: "true",
    ...(POLLINATIONS_TOKEN ? { token: POLLINATIONS_TOKEN } : {}),
    ...(job.enhance && !useGemini ? { enhance: "true" } : {}),
  });
  const url = `${ENDPOINT}${encodeURIComponent(prompt)}?${query}`;
  let lastError = "the free generator did not answer";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const wait = state.nextAt - Date.now();
    /* Not enough time left for another try (with a reasonable request). */
    if (Date.now() + Math.max(0, wait) + 20_000 > deadline) break;
    if (wait > 0) await sleep(wait);
    state.nextAt = Date.now() + GAP_MS;

    let response: { status: number; type: string; body: Buffer };
    try {
      response = await httpGet(
        url,
        Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()),
        2,
        POLLINATIONS_TOKEN ? { authorization: `Bearer ${POLLINATIONS_TOKEN}` } : {},
      );
    } catch (caught) {
      lastError = caught instanceof Error ? caught.message : String(caught);
      continue;
    }
    if (response.status === 200 && response.type.startsWith("image/")) return response.body;

    const text = response.body.toString("utf8");
    const message = errorMessage(text) ?? `free generator error (${response.status})`;
    if (response.status === 402 || response.status === 429) {
      const retry = /retry after (\d+)\s*s/i.exec(text);
      state.nextAt = Date.now() + (retry ? Number(retry[1]) + 1 : GAP_MS / 1000) * 1000;
      lastError = message;
      continue;
    }
    if (response.status >= 500 || response.status === 0) {
      lastError = message;
      continue;
    }
    throw new Error(message);
  }
  throw new Error(`${lastError} — try again in a minute`);
}

/* node:https rather than fetch: this runs after the server action that queued
   it has answered, outside anything Next should be tracking. */
function httpGet(
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  redirects = 2,
  headers: Record<string, string> = {},
): Promise<{ status: number; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { headers: { accept: "image/*,application/json", "user-agent": "OpenHiggsfield-free/1.0", ...headers } },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        if (status >= 300 && status < 400 && location && redirects > 0) {
          response.resume();
          resolve(httpGet(new URL(location, url).toString(), timeoutMs, redirects - 1, headers));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status,
            type: String(response.headers["content-type"] ?? ""),
            body: Buffer.concat(chunks),
          }),
        );
        response.on("error", reject);
      },
    );
    request.setTimeout(timeoutMs, () =>
      request.destroy(new Error("the free generator timed out")),
    );
    request.on("error", reject);
  });
}

function errorMessage(text: string): string | undefined {
  try {
    const parsed = JSON.parse(text) as { error?: { message?: unknown } | string; message?: unknown };
    const message =
      typeof parsed.error === "string"
        ? parsed.error
        : typeof parsed.error?.message === "string"
          ? parsed.error.message
          : typeof parsed.message === "string"
            ? parsed.message
            : undefined;
    return message?.replace(/,? or get unlimited images with a pollen key.*$/i, "");
  } catch {
    return undefined;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
