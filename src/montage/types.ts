/* The montage project — what /montage edits and what the engine renders. */

export type Ratio = "9:16" | "16:9" | "1:1";
export type Fit = "fill" | "fit" | "blur";
export type Quality = "hd" | "fast";

export type Clip = {
  id: string;
  kind: "video" | "image";
  name: string;
  /** what the browser plays: an object URL (local file) or the remote URL */
  src: string;
  /** a file from this device, when it is one */
  file?: Blob;
  /** length of the source in seconds (images: 0) */
  length: number;
  /** trim in and out, in seconds of the source (images: 0 and the duration) */
  start: number;
  end: number;
  /** words drawn over the clip (top), optional */
  text: string;
};

export type Track = { name: string; file: Blob; src: string; length: number };

export type Cue = { start: number; end: number; text: string };

export type Settings = {
  ratio: Ratio;
  fit: Fit;
  quality: Quality;
  keepClipSound: boolean;
  clipVolume: number;
  trackVolume: number;
  fade: boolean;
  subtitleSize: "s" | "m" | "l";
};

export const DEFAULT_SETTINGS: Settings = {
  ratio: "9:16",
  fit: "blur",
  quality: "hd",
  keepClipSound: true,
  clipVolume: 1,
  trackVolume: 1,
  fade: true,
  subtitleSize: "m",
};

export const MAX_SECONDS = 180;

export function clipSeconds(clip: Clip): number {
  return Math.max(0.1, clip.end - clip.start);
}

export function totalSeconds(clips: Clip[]): number {
  return clips.reduce((sum, clip) => sum + clipSeconds(clip), 0);
}

export function frameSize(ratio: Ratio, quality: Quality): { width: number; height: number } {
  const long = quality === "hd" ? 1280 : 854;
  const short = quality === "hd" ? 720 : 480;
  if (ratio === "16:9") return { width: long, height: short };
  if (ratio === "1:1") return { width: short, height: short };
  return { width: short, height: long };
}
