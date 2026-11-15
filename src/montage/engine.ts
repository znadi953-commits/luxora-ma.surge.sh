"use client";

import { buildAss } from "./ass";
import {
  clipSeconds,
  frameSize,
  moveScale,
  moveShift,
  totalSeconds,
  type Clip,
  type Cue,
  type Move,
  type Settings,
  type Track,
} from "./types";

/* The montage engine: FFmpeg compiled to WebAssembly (ffmpeg.wasm), running
   in this browser — nothing is uploaded, nothing waits on a server. The small
   class and worker files are served from /ffmpeg (a worker must be
   same-origin); the 32 MB core comes once from jsDelivr and then from the
   browser cache. Kdenlive renders with FFmpeg too (through MLT). */

const CORE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
const CORE_BYTES = 32_232_419;
const FONT = "/fonts/plex-arabic-bold.ttf";
/** la cadence du MP4, lue aussi par l'inspecteur du montage : un seul chiffre, pas deux */
export const FPS = 30;

type LogEvent = { type: string; message: string };
type FFmpeg = {
  load(config: { coreURL: string; wasmURL: string }): Promise<boolean>;
  exec(args: string[], timeout?: number): Promise<number>;
  writeFile(path: string, data: Uint8Array | string): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<boolean>;
  createDir(path: string): Promise<boolean>;
  on(event: "log", callback: (event: LogEvent) => void): void;
  off(event: "log", callback: (event: LogEvent) => void): void;
  terminate(): void;
};

export type Phase = "engine" | "files" | "render";
export type OnProgress = (phase: Phase, fraction: number) => void;

let engine: Promise<FFmpeg> | null = null;
let coreUrls: Promise<{ coreURL: string; wasmURL: string }> | null = null;

/* a dynamic import the bundler leaves alone: the files are fetched at runtime */
const importAtRuntime = new Function("url", "return import(url)") as (url: string) => Promise<{ FFmpeg: new () => FFmpeg }>;

async function download(url: string, type: string, onProgress?: (fraction: number) => void, expected = 0): Promise<string> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Could not download the video engine (${response.status})`);
  const total = Number(response.headers.get("content-length")) || expected;
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total) onProgress?.(Math.min(0.99, received / total));
  }
  return URL.createObjectURL(new Blob(chunks, { type }));
}

export function engineLoaded(): boolean {
  return engine !== null;
}

export function loadEngine(onProgress?: (fraction: number) => void): Promise<FFmpeg> {
  engine ??= (async () => {
    coreUrls ??= (async () => ({
      coreURL: await download(`${CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await download(`${CORE}/ffmpeg-core.wasm`, "application/wasm", onProgress, CORE_BYTES),
    }))().catch((error) => {
      coreUrls = null;
      throw error;
    });
    const [{ FFmpeg: Engine }, urls, font] = await Promise.all([
      importAtRuntime("/ffmpeg/index.js"),
      coreUrls,
      fetch(FONT).then(async (response) => new Uint8Array(await response.arrayBuffer())),
    ]);
    const ffmpeg = new Engine();
    await ffmpeg.load(urls);
    await ffmpeg.createDir("/fonts");
    await ffmpeg.writeFile("/fonts/plex.ttf", font);
    await ffmpeg.createDir("/in");
    await ffmpeg.createDir("/work");
    onProgress?.(1);
    return ffmpeg;
  })().catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
}

/** Stops a render at once (the engine reloads from cache next time). */
export function stopEngine() {
  if (!engine) return;
  void engine.then((ffmpeg) => ffmpeg.terminate()).catch(() => undefined);
  engine = null;
}

/* ───────── helpers ───────── */

function extOf(name: string, type: string, fallback: string): string {
  const fromName = /\.([a-z0-9]{2,4})$/i.exec(name)?.[1]?.toLowerCase();
  if (fromName) return fromName;
  const fromType = /\/(?:x-)?([a-z0-9]+)/i.exec(type)?.[1]?.toLowerCase();
  return fromType === "quicktime" ? "mov" : fromType === "mpeg" ? "mp3" : fromType || fallback;
}

async function bytesOf(clipOrTrack: { file?: Blob; src: string; name: string }): Promise<{ data: Uint8Array; type: string }> {
  if (clipOrTrack.file) return { data: new Uint8Array(await clipOrTrack.file.arrayBuffer()), type: clipOrTrack.file.type };
  const response = await fetch(clipOrTrack.src, { mode: "cors" }).catch(() => null);
  if (!response?.ok) throw new Error(`“${clipOrTrack.name}” could not be loaded here — save it to the phone and add it from there.`);
  return { data: new Uint8Array(await response.arrayBuffer()), type: response.headers.get("content-type") ?? "" };
}

async function run(ffmpeg: FFmpeg, args: string[], onTime?: (seconds: number) => void): Promise<string[]> {
  const logs: string[] = [];
  const listen = ({ message }: LogEvent) => {
    logs.push(message);
    if (logs.length > 400) logs.splice(0, 100);
    const time = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message);
    if (time && onTime) onTime(Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]));
  };
  ffmpeg.on("log", listen);
  try {
    const code = await ffmpeg.exec(args);
    if (code !== 0) {
      const reason = logs.filter((line) => /error|invalid|no such|failed|not found|unable/i.test(line)).slice(-3).join(" · ");
      throw new Error(`The video engine stopped (${code})${reason ? `: ${reason}` : ""}`);
    }
    return logs;
  } finally {
    ffmpeg.off("log", listen);
  }
}

async function hasAudio(ffmpeg: FFmpeg, path: string): Promise<boolean> {
  const logs: string[] = [];
  const listen = ({ message }: LogEvent) => logs.push(message);
  ffmpeg.on("log", listen);
  try {
    await ffmpeg.exec(["-hide_banner", "-i", path]);
  } finally {
    ffmpeg.off("log", listen);
  }
  return logs.some((line) => /Stream #\d+:\d+.*Audio:/.test(line));
}

const n = (value: number) => (Math.round(value * 1000) / 1000).toString();

function frameChain(fit: Settings["fit"], width: number, height: number, label: string, out: string): string {
  if (fit === "fill") return `[${label}]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}[${out}]`;
  if (fit === "fit")
    return `[${label}]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black[${out}]`;
  /* blurred copy behind, whole picture in front — blurred small, then enlarged */
  const w = Math.round(width / 4 / 2) * 2;
  const h = Math.round(height / 4 / 2) * 2;
  return (
    `[${label}]split=2[${label}b][${label}f];` +
    `[${label}b]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=8:2,scale=${width}:${height},eq=brightness=-0.08[${label}bg];` +
    `[${label}f]scale=${width}:${height}:force_original_aspect_ratio=decrease[${label}fg];` +
    `[${label}bg][${label}fg]overlay=(W-w)/2:(H-h)/2[${out}]`
  );
}

/* Every camera move, as FFmpeg filters — this is the part of /montage that
 *  actually moves the picture in the exported file. The frame is first doubled
 *  (2x), then zoompan reads a WxH window out of it: at zoom 2 the window is the
 *  frame exactly, at zoom 2.16 it has closed in by 8%, and sliding x/y moves
 *  that window across the room the doubled picture leaves. Same numbers as
 *  types.ts (moveScale / moveShift), so the preview and the MP4 agree. */
function moveChain(move: Move | undefined, width: number, height: number, seconds: number, label: string, out: string): string[] {
  if (!move || move === "none") return [];
  const frames = Math.max(2, Math.round(seconds * FPS));
  const [from, to] = moveScale(move);
  const shift = moveShift(move);
  const at = (value: number) => (Math.round(value * 10000) / 10000).toString();
  /* the picture is drawn every frame at its own size (scale eval=frame), then a
     window of exactly the frame is read out of it: the window shrinks for a
     zoom and slides across the room the overscan leaves for a pan. All of it is
     plain per-frame arithmetic with `n`, which is what ffmpeg.wasm re-evaluates
     without its default zoompan (that one re-frames every picture to the output
     size first, so it cannot tell a wide video from a tall one). */
  const scale = from === to ? at(from) : `${at(from)}+${at(to - from)}*n/${frames}`;
  const axis = (a: number, b: number) =>
    a === b ? at(a) : `${at(a)}+${at(b - a)}*n/${frames}`;
  return [
    `[${label}]scale=w='${width}*(${scale})':h='${height}*(${scale})':eval=frame:flags=bilinear[mz${out}]`,
    `[mz${out}]crop=${width}:${height}:'(in_w-${width})*(${axis(shift.x[0], shift.x[1])})':'(in_h-${height})*(${axis(shift.y[0], shift.y[1])})':exact=1[mc${out}]`,
    `[mc${out}]trim=duration=${seconds}[${out}]`,
  ];
}

type Project = { clips: Clip[]; track: Track | null; cues: Cue[]; settings: Settings };

type Inputs = { args: string[]; clipInput: (number | null)[]; clipAudio: boolean[]; trackInput: number | null; files: string[] };

async function writeInputs(ffmpeg: FFmpeg, project: Project, withVideo: boolean, onProgress?: OnProgress): Promise<Inputs> {
  const { clips, track, settings } = project;
  const args: string[] = [];
  const clipInput: (number | null)[] = [];
  const clipAudio: boolean[] = [];
  const files: string[] = [];
  let index = 0;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i]!;
    onProgress?.("files", i / (clips.length + (track ? 1 : 0)));
    const needed = withVideo || (clip.kind === "video" && settings.keepClipSound);
    if (!needed) {
      clipInput.push(null);
      clipAudio.push(false);
      continue;
    }
    const { data, type } = await bytesOf(clip);
    const path = `/in/c${i}.${extOf(clip.name, type, clip.kind === "image" ? "jpg" : "mp4")}`;
    await ffmpeg.writeFile(path, data);
    files.push(path);
    if (clip.kind === "image") {
      args.push("-loop", "1", "-framerate", String(FPS), "-t", n(clipSeconds(clip)), "-i", path);
    } else {
      /* seek on the input: quick even deep into a long file, and the clip starts at 0 */
      args.push("-ss", n(clip.start), "-t", n(clipSeconds(clip)), "-i", path);
    }
    clipInput.push(index++);
    clipAudio.push(clip.kind === "video" && settings.keepClipSound && (await hasAudio(ffmpeg, path)));
  }
  let trackInput: number | null = null;
  if (track) {
    onProgress?.("files", clips.length / (clips.length + 1));
    const { data, type } = await bytesOf(track);
    const path = `/in/track.${extOf(track.name, type, "mp3")}`;
    await ffmpeg.writeFile(path, data);
    files.push(path);
    args.push("-i", path);
    trackInput = index++;
  }
  onProgress?.("files", 1);
  return { args, clipInput, clipAudio, trackInput, files };
}

/* every clip's sound (silence where there is none), joined, then the voice or music over it */
function audioGraph(project: Project, inputs: Inputs, total: number): string[] {
  const { clips, settings } = project;
  const parts: string[] = [];
  const fmt = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo";
  clips.forEach((clip, i) => {
    const length = n(clipSeconds(clip));
    const input = inputs.clipInput[i];
    if (input !== null && input !== undefined && inputs.clipAudio[i]) {
      parts.push(`[${input}:a]asetpts=PTS-STARTPTS,${fmt},apad,atrim=duration=${length}[a${i}]`);
    } else {
      parts.push(`anullsrc=r=44100:cl=stereo,atrim=duration=${length},aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
    }
  });
  parts.push(`${clips.map((_, i) => `[a${i}]`).join("")}concat=n=${clips.length}:v=0:a=1,volume=${n(settings.clipVolume)}[aclips]`);
  let last = "aclips";
  if (inputs.trackInput !== null) {
    parts.push(`[${inputs.trackInput}:a]${fmt},volume=${n(settings.trackVolume)},apad,atrim=duration=${n(total)}[atrack]`);
    parts.push(`[aclips][atrack]amix=inputs=2:duration=first:dropout_transition=0,volume=2[amix]`);
    last = "amix";
  }
  if (settings.fade && total > 1.5) {
    parts.push(`[${last}]afade=t=in:st=0:d=0.3,afade=t=out:st=${n(Math.max(0, total - 0.6))}:d=0.6[aout]`);
  } else parts.push(`[${last}]anull[aout]`);
  return parts;
}

async function cleanup(ffmpeg: FFmpeg, files: string[]) {
  for (const file of files) await ffmpeg.deleteFile(file).catch(() => undefined);
}

/** Renders the whole montage to an MP4 (H.264 + AAC). */
export async function renderMontage(project: Project, onProgress: OnProgress): Promise<Blob> {
  const { clips, cues, settings } = project;
  if (!clips.length) throw new Error("Add at least one clip.");
  const ffmpeg = await loadEngine((fraction) => onProgress("engine", fraction));
  const { width, height } = frameSize(settings.ratio, settings.quality);
  const total = totalSeconds(clips);
  const inputs = await writeInputs(ffmpeg, project, true, onProgress);
  const files = [...inputs.files];
  try {
    const parts: string[] = [];
    clips.forEach((clip, i) => {
      const input = inputs.clipInput[i]!;
      const length = n(clipSeconds(clip));
      /* the input is already cut to the clip (-ss/-t, or -t for a still); a file
         shorter than asked holds its last frame, and trim keeps the length exact */
      parts.push(`[${input}:v]setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${length},trim=duration=${length}[r${i}]`);
      parts.push(frameChain(settings.fit, width, height, `r${i}`, `f${i}`));
      /* the camera move (if any) sits between the frame and the encode */
      const motion = moveChain(clip.move, width, height, clipSeconds(clip), `f${i}`, `m${i}`);
      if (motion.length) {
        parts.push(...motion);
        parts.push(`[m${i}]fps=${FPS},format=yuv420p,setsar=1[v${i}]`);
      } else {
        parts.push(`[f${i}]fps=${FPS},format=yuv420p,setsar=1[v${i}]`);
      }
    });
    parts.push(`${clips.map((_, i) => `[v${i}]`).join("")}concat=n=${clips.length}:v=1:a=0[vcat]`);
    let video = "vcat";
    if (settings.fade && total > 1.5) {
      parts.push(`[vcat]fade=t=in:st=0:d=0.35,fade=t=out:st=${n(Math.max(0, total - 0.5))}:d=0.5[vfade]`);
      video = "vfade";
    }
    const ass = buildAss(clips, cues, settings, width, height);
    if (ass) {
      await ffmpeg.writeFile("/work/text.ass", new TextEncoder().encode(ass));
      files.push("/work/text.ass");
      parts.push(`[${video}]ass=/work/text.ass:fontsdir=/fonts[vtext]`);
      video = "vtext";
    }
    parts.push(...audioGraph(project, inputs, total));
    files.push("/work/out.mp4");
    await run(
      ffmpeg,
      [
        "-hide_banner",
        ...inputs.args,
        "-filter_complex",
        parts.join(";"),
        "-map",
        `[${video}]`,
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        settings.quality === "hd" ? "23" : "27",
        "-pix_fmt",
        "yuv420p",
        "-r",
        String(FPS),
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-t",
        n(total),
        "-movflags",
        "+faststart",
        "/work/out.mp4",
      ],
      (seconds) => onProgress("render", Math.min(0.99, seconds / total)),
    );
    const data = await ffmpeg.readFile("/work/out.mp4");
    if (typeof data === "string" || data.length < 1000) throw new Error("The video engine made an empty file.");
    onProgress("render", 1);
    return new Blob([new Uint8Array(data)], { type: "video/mp4" });
  } finally {
    await cleanup(ffmpeg, files);
  }
}

/** The montage's sound alone (clips + voice), as 16 kHz mono WAV — for Whisper. */
export async function renderSound(project: Project, onProgress: OnProgress): Promise<Blob> {
  const { clips } = project;
  if (!clips.length) throw new Error("Add at least one clip.");
  const ffmpeg = await loadEngine((fraction) => onProgress("engine", fraction));
  const total = totalSeconds(clips);
  const inputs = await writeInputs(ffmpeg, project, false, onProgress);
  const files = [...inputs.files, "/work/sound.wav"];
  try {
    await run(
      ffmpeg,
      ["-hide_banner", ...inputs.args, "-filter_complex", audioGraph(project, inputs, total).join(";"), "-map", "[aout]", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-t", n(total), "/work/sound.wav"],
      (seconds) => onProgress("render", Math.min(0.99, seconds / total)),
    );
    const data = await ffmpeg.readFile("/work/sound.wav");
    if (typeof data === "string") throw new Error("No sound came out.");
    return new Blob([new Uint8Array(data)], { type: "audio/wav" });
  } finally {
    await cleanup(ffmpeg, files);
  }
}

/* ───────── frames → MP4, for the Motion page ───────── */

/** Encodes still frames (JPEG, drawn by the caller) into an H.264 MP4. */
export async function encodeFrames(
  frameCount: number,
  getFrame: (index: number) => Promise<Blob>,
  fps: number,
  onProgress: OnProgress,
): Promise<Blob> {
  const ffmpeg = await loadEngine((fraction) => onProgress("engine", fraction));
  const files: string[] = [];
  const out = "/work/motion.mp4";
  try {
    for (let index = 0; index < frameCount; index++) {
      const blob = await getFrame(index);
      const name = `/work/m${String(index).padStart(5, "0")}.jpg`;
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      files.push(name);
      onProgress("files", (index + 1) / frameCount);
    }
    await run(
      ffmpeg,
      ["-framerate", String(fps), "-i", "/work/m%05d.jpg", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-y", out],
      (seconds) => onProgress("render", Math.min(1, seconds / (frameCount / fps))),
    );
    const data = await ffmpeg.readFile(out);
    if (typeof data === "string" || data.length < 1000) throw new Error("The video engine made an empty file");
    return new Blob([data as BlobPart], { type: "video/mp4" });
  } finally {
    await cleanup(ffmpeg, [...files, out]);
  }
}
