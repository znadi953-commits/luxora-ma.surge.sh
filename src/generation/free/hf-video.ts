import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import type { GenerationStatus } from "../platform";
import { enhanceWithGemini, geminiConfigured } from "./gemini-prompt";
import { downloadGradioFile, gradioFileUrl, runGradio } from "./gradio";
import { FREE_MEDIA_DIR } from "./pollinations";

/* Free text-to-video on a public Hugging Face ZeroGPU Space (LTX-Video
   distilled, by Lightricks). ZeroGPU is free within a daily GPU quota: about
   2 minutes for anonymous callers — shared by everything behind this server's
   IP — and 5 minutes with a free Hugging Face account token in HF_TOKEN.

   Two ways to run: a one-at-a-time queue on a long-lived server (enqueue +
   status), or generateFreeVideoNow() inside the request on serverless hosts,
   where no memory survives between calls. Server-only module. */

const SPACE = (
  process.env.FREE_VIDEO_SPACE_URL?.trim() || "https://lightricks-ltx-video-distilled.hf.space"
).replace(/\/+$/, "");
const API_NAME = "text_to_video";
const LABEL = "free video GPU";
const NEGATIVE = "worst quality, inconsistent motion, blurry, jittery, distorted";
const MAX_PENDING = 6;
const MAX_PROMPT = 1500;
const JOB_ID = /^free_v_[0-9a-f-]{36}$/;

export type FreeVideoInput = {
  prompt: string;
  width: number;
  height: number;
  duration: number;
  enhance: boolean;
};

type VideoJob = FreeVideoInput & {
  id: string;
  status: "queued" | "in_progress" | "completed" | "failed";
  error?: string;
};

type VideoState = {
  jobs: Map<string, VideoJob>;
  queue: string[];
  running: boolean;
};

const globalStore = globalThis as typeof globalThis & { __ohfFreeVideos?: VideoState };
const state: VideoState = (globalStore.__ohfFreeVideos ??= {
  jobs: new Map(),
  queue: [],
  running: false,
});

export function isFreeVideoRequestId(requestId: string): boolean {
  return requestId.startsWith("free_v_");
}

export function freeVideoFile(requestId: string): string | null {
  return JOB_ID.test(requestId) ? path.join(FREE_MEDIA_DIR, `${requestId}.mp4`) : null;
}

function cleanPrompt(raw: string): string {
  const prompt = raw.trim().slice(0, MAX_PROMPT);
  if (!prompt) throw new Error("Enter a prompt");
  return prompt;
}

export function enqueueFreeVideo(input: FreeVideoInput): string {
  const prompt = cleanPrompt(input.prompt);
  if (state.queue.length >= MAX_PENDING) {
    throw new Error("The free video queue is full — wait for the clips in progress to finish");
  }
  const id = `free_v_${randomUUID()}`;
  state.jobs.set(id, { ...input, id, prompt, status: "queued" });
  state.queue.push(id);
  void pump();
  return id;
}

/** Generates one clip inside the current request and returns the MP4 bytes. */
export async function generateFreeVideoNow(input: FreeVideoInput): Promise<Buffer> {
  /* Serverless functions stop at 300 s: leave room to download and store. */
  return generate({ ...input, prompt: cleanPrompt(input.prompt) }, 230_000);
}

export function freeVideoStatus(requestId: string): GenerationStatus {
  const url = `/api/free-media/${requestId}.mp4`;
  const job = state.jobs.get(requestId);
  if (!job) {
    const file = freeVideoFile(requestId);
    return file && existsSync(file)
      ? { status: "completed", requestId, video: { url } }
      : {
          status: "failed",
          requestId,
          error: "this free video was lost when the server restarted — generate it again",
        };
  }
  if (job.status === "completed") return { status: "completed", requestId, video: { url } };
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
        const bytes = await generate(job, 8 * 60_000);
        await mkdir(FREE_MEDIA_DIR, { recursive: true });
        await writeFile(freeVideoFile(id)!, bytes);
        job.status = "completed";
      } catch (caught) {
        job.status = "failed";
        job.error = caught instanceof Error ? caught.message : String(caught);
        console.warn("[free-video] failed", { id, error: job.error });
      }
    }
  } finally {
    state.running = false;
  }
}

async function generate(job: FreeVideoInput, timeoutMs: number): Promise<Buffer> {
  const prompt =
    job.enhance && geminiConfigured() ? await enhanceWithGemini(job.prompt, "video") : job.prompt;
  if (prompt !== job.prompt) console.info("[free-video] prompt", { original: job.prompt, enhanced: prompt });

  const output = await runGradio({
    space: SPACE,
    apiName: API_NAME,
    label: LABEL,
    timeoutMs,
    data: [prompt, NEGATIVE, null, null, job.height, job.width, "text-to-video", job.duration, 9, 42, true, 1, true],
  });
  const url = gradioFileUrl(SPACE, output[0]);
  if (!url) throw new Error("the free video GPU returned no video");
  return downloadGradioFile(url, LABEL);
}
