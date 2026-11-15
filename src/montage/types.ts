/* The montage project — what /montage edits and what the engine renders. */

export type Ratio = "9:16" | "16:9" | "1:1";
export type Fit = "fill" | "fit" | "blur";
export type Quality = "hd" | "fast";

/* How a clip moves while it plays. This is not decoration: every move here is
   rendered into the exported MP4 by FFmpeg (see the zoompan chain in
   engine.ts), and the same move is what the preview plays on screen. */
export type Move = "none" | "in" | "out" | "left" | "right" | "push";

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
  /** the camera move baked into the render; "none" (or missing) holds still */
  move?: Move;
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

/** The five moves, with the words the editor shows under each one. */
export const MOVES: { id: Move; name: string; hint: string }[] = [
  { id: "none", name: "Still", hint: "no movement" },
  { id: "in", name: "Zoom in", hint: "closes in" },
  { id: "out", name: "Zoom out", hint: "opens up" },
  { id: "left", name: "Pan →", hint: "right to left" },
  { id: "right", name: "Pan ←", hint: "left to right" },
  { id: "push", name: "Push", hint: "forward and down" },
];

/** The strength of every move, in one place: the render and the preview read
 *  the same numbers, so what you see is what the MP4 does. */
export const MOVE_AMOUNT = 0.16;

/** scale at the start and at the end of a move (1 = the framed picture, as it is) */
export function moveScale(move: Move | undefined): [number, number] {
  if (move === "in" || move === "push") return [1, 1 + MOVE_AMOUNT];
  if (move === "out") return [1 + MOVE_AMOUNT, 1];
  /* a pan needs room to travel: hold the same overscan from first frame to last */
  if (move === "left" || move === "right") return [1 + MOVE_AMOUNT, 1 + MOVE_AMOUNT];
  return [1, 1];
}

/** how far the window slides, as a fraction of the room it has (0 = still) */
export function moveShift(move: Move | undefined): { x: [number, number]; y: [number, number] } {
  if (move === "left") return { x: [0, 1], y: [0.5, 0.5] };
  if (move === "right") return { x: [1, 0], y: [0.5, 0.5] };
  if (move === "push") return { x: [0.5, 0.5], y: [0, 1] };
  return { x: [0.5, 0.5], y: [0.5, 0.5] };
}

export function clipSeconds(clip: Clip): number {
  return Math.max(0.1, clip.end - clip.start);
}

/** Le plan sous une seconde donnée de la timeline, et le temps à lire dedans.
 *  Une seule définition : la prise d'image, les scopes et la tête de lecture doivent tomber sur la
 *  même frame, sinon on croit lire l'image qu'on voit et on lit celle d'à côté. */
export function clipAt(clips: Clip[], seconds: number): { clip: Clip; local: number; start: number } | null {
  if (!clips.length) return null;
  const at = Math.max(0, seconds);
  let acc = 0;
  for (const clip of clips) {
    const length = clipSeconds(clip);
    if (at < acc + length || clip === clips[clips.length - 1]) {
      return { clip, local: clip.start + Math.max(0, Math.min(at - acc, length - 0.03)), start: acc };
    }
    acc += length;
  }
  return null;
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
