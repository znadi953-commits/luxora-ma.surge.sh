"use client";

/* Option B of «video in a published page»: re-encode the phone's clip in the browser
   (FFmpeg compiled to WebAssembly — the same engine /montage uses) BEFORE it goes anywhere.
   Result: H.264 MP4 (+AAC), max 720p, faststart (plays while downloading), metadata stripped.
   If encoding is not worth it (small file, timeout, phone out of memory), the caller falls back
   to uploading the original file — the <video> tag works either way. */

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
const MAX_BYTES = 250 * 1024 * 1024; /* bigger than this, the WASM heap is not the one to try it on */
const SKIP_BELOW = 8 * 1024 * 1024;  /* an already-small clip does not need "compression" */
const TIMEOUT_MS = 150_000;

type FFmpeg = {
  load(config: { coreURL: string; wasmURL: string }): Promise<boolean>;
  exec(args: string[], timeout?: number): Promise<number>;
  writeFile(path: string, data: Uint8Array): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array | string>;
  terminate(): void;
};

const importAtRuntime = new Function("url", "return import(url)") as (url: string) => Promise<{ FFmpeg: new () => FFmpeg }>;

let engine: Promise<FFmpeg> | null = null;

async function core(): Promise<{ coreURL: string; wasmURL: string }> {
  const [ffmpegCore, ffmpegWasm] = await Promise.all([
    fetch(`${CORE}/ffmpeg-core.js`).then((r) => r.text()),
    fetch(`${CORE}/ffmpeg-core.wasm`).then((r) => r.arrayBuffer()),
  ]);
  return {
    coreURL: URL.createObjectURL(new Blob([ffmpegCore], { type: "text/javascript" })),
    wasmURL: URL.createObjectURL(new Blob([ffmpegWasm], { type: "application/wasm" })),
  };
}

async function getEngine(): Promise<FFmpeg> {
  engine ??= (async () => {
    const urls = await core();
    const ffmpeg = new (await importAtRuntime("/ffmpeg/index.js")).FFmpeg();
    await ffmpeg.load(urls);
    return ffmpeg;
  })();
  return engine;
}

/** Returns a site-ready MP4 (or the original File when compressing is not useful/possible). */
export async function compressForSite(file: File): Promise<File> {
  if (file.size <= SKIP_BELOW) return file;
  if (file.size > MAX_BYTES) return file;
  try {
    const ffmpeg = await getEngine();
    const src = new Uint8Array(await file.arrayBuffer());
    await ffmpeg.writeFile("in.mp4", src);
    const code = await ffmpeg.exec(
      [
        "-y",
        "-i", "in.mp4",
        "-vf", "scale=-2:'min(720,ih)'",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "28",
        "-movflags", "+faststart",
        "-map_metadata", "-1",
        "-c:a", "aac",
        "-b:a", "96k",
        "out.mp4",
      ],
      TIMEOUT_MS,
    );
    if (code !== 0) throw new Error(`ffmpeg exit ${code}`);
    const data = await ffmpeg.readFile("out.mp4");
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    const name = file.name.replace(/\.(mp4|m4v|webm|mov)$/i, "") + ".mp4";
    return new File([bytes.buffer as ArrayBuffer], name, { type: "video/mp4" });
  } catch (error) {
    console.warn("[transcode] compress failed — using the original file:", error instanceof Error ? error.message : error);
    return file;
  }
}
