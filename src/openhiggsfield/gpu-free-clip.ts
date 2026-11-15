"use client";

import { encodeFrames } from "@/montage/engine";

/* A clip that needs no GPU.
 *
 * The free AI video models run on Hugging Face's shared ZeroGPU pool: a few
 * minutes a day for everybody, and when they are gone the answer is a refusal,
 * not a video. This module is the way out of that wall, and it runs where the
 * GPU is not needed at all — in the visitor's own browser:
 *
 *   1. one free still, from Pollinations (keyless, no GPU, ~6 s);
 *   2. that still is drawn again frame by frame — a slow push in, a breath of
 *      grain, a fade at both ends;
 *   3. the frames are encoded to a real MP4 by ffmpeg.wasm, the same engine the
 *      Montage page already uses.
 *
 * It is not an AI video: the motion is the camera's, not the model's. That is
 * said out loud in the button that starts it, because a person who asked for a
 * video deserves to know what they are getting. What it does give them is a
 * file, in seconds, when the GPU says no.
 */

/** The failure texts that mean the shared GPU is spent rather than broken. */
const GPU_GONE = /gpu (time|runs?)|used up|runs limit|zerogpu|quota/i;

export function isGpuGone(message: string | null | undefined): boolean {
  return Boolean(message && GPU_GONE.test(message));
}

const SIZES: Record<string, readonly [number, number]> = {
  "1:1": [1024, 1024],
  "16:9": [1280, 720],
  "9:16": [720, 1280],
  "4:3": [1024, 768],
  "3:4": [768, 1024],
  "3:2": [1152, 768],
  "2:3": [768, 1152],
};

const FPS = 24;

export type ClipUpdate = { text: string; fraction: number };

export type GpuFreeClip = { blob: Blob; url: string; still: string; seconds: number };

export async function makeGpuFreeClip(input: {
  prompt: string;
  ratio?: string;
  seconds?: number;
  /** which of the four pan moves to use — the caller passes something stable per call */
  move?: number;
  onUpdate?: (update: ClipUpdate) => void;
}): Promise<GpuFreeClip> {
  const prompt = input.prompt.trim().slice(0, 900);
  if (!prompt) throw new Error("Write what the clip should show first");
  const ratio = input.ratio && SIZES[input.ratio] ? input.ratio : "16:9";
  const seconds = Math.min(8, Math.max(2, input.seconds ?? 4));
  const say = input.onUpdate ?? (() => undefined);

  say({ text: "Drawing the picture (no GPU)…", fraction: 0.02 });
  const response = await fetch("/api/router/media", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "image", prompt, ratio }),
  });
  const still = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!response.ok || !still?.url) throw new Error(still?.error ?? "the free image step failed");
  say({ text: "Reading the picture…", fraction: 0.08 });

  const bitmap = await loadBitmap(still.url);
  const [width, height] = SIZES[ratio]!;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("this browser cannot draw a clip");

  const grain = makeGrain(96);
  const frames = Math.round(seconds * FPS);
  const blob = await encodeFrames(
    frames,
    async (index) => {
      drawFrame(context, bitmap, index / frames, width, height, grain, input.move ?? 0);
      return await toJpeg(canvas);
    },
    FPS,
    (phase, fraction) => {
      if (phase === "engine") {
        say({ text: "Loading the video engine (32 MB, once)…", fraction: 0.1 + fraction * 0.25 });
      } else if (phase === "files") {
        say({ text: `Drawing the frames… ${Math.round(fraction * 100)}%`, fraction: 0.35 + fraction * 0.4 });
      } else {
        say({ text: `Encoding the MP4… ${Math.round(fraction * 100)}%`, fraction: 0.75 + fraction * 0.25 });
      }
    },
  );
  return { blob, url: URL.createObjectURL(blob), still: still.url, seconds };
}

function drawFrame(
  context: CanvasRenderingContext2D,
  image: ImageBitmap,
  progress: number,
  width: number,
  height: number,
  grain: HTMLCanvasElement,
  move: number,
) {
  /* the camera: a slow push with a drift, chosen from four moves so two clips
     made from the same picture do not look identical */
  const ease = progress * progress * (3 - 2 * progress);
  const zoom = 1.02 + ease * 0.13;
  const drift = (ease - 0.5) * 0.05;
  const horizontal = move % 2 === 0;
  const direction = move < 2 ? 1 : -1;
  const focusX = horizontal ? 0.5 + drift * direction : 0.5;
  const focusY = horizontal ? 0.5 : 0.5 + drift * direction;

  /* cover-fit: the picture fills the frame at its own aspect, then the zoom.
     The focus point is put in the middle of the frame, then clamped so no black
     edge can ever show at the borders. */
  const scale = Math.max((width / image.width) * zoom, (height / image.height) * zoom);
  const drawW = image.width * scale;
  const drawH = image.height * scale;
  const x = clamp(width / 2 - drawW * focusX, width - drawW, 0);
  const y = clamp(height / 2 - drawH * focusY, height - drawH, 0);
  context.fillStyle = "#08080a";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, x, y, drawW, drawH);

  /* grain, at a whisper: it keeps a slow push from looking like a flat pan */
  context.globalAlpha = 0.05;
  for (let gx = 0; gx < width; gx += grain.width) {
    for (let gy = 0; gy < height; gy += grain.height) context.drawImage(grain, gx, gy);
  }
  context.globalAlpha = 1;

  /* the ends: a short fade in and out, so the clip does not start mid-motion */
  const fade = Math.min(1, Math.min(progress, 1 - progress) / 0.08);
  if (fade < 1) {
    context.fillStyle = `rgba(0,0,0,${1 - Math.max(0, fade)})`;
    context.fillRect(0, 0, width, height);
  }
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function makeGrain(size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const image = context.createImageData(size, size);
    for (let index = 0; index < image.data.length; index += 4) {
      const value = 110 + Math.random() * 90;
      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("a frame could not be drawn"))), "image/jpeg", 0.92);
  });
}

async function loadBitmap(url: string): Promise<ImageBitmap> {
  /* the blob store sends CORS *, so the bytes can be read here and drawn
     without tainting the canvas */
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) throw new Error("the picture could not be read");
  const blob = await response.blob();
  return await createImageBitmap(blob);
}
