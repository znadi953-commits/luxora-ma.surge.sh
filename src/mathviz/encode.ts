/* From a scene to an MP4, with no server: the frames are drawn here and handed to FFmpeg compiled to
 * WebAssembly — the same engine /montage and /motion use (encodeFrames, in src/montage/engine.ts),
 * loaded once and shared.
 *
 * The alternative everyone ships is a MediaRecorder capture, and it has two problems this studio
 * cannot live with: it records in real time (a 30-second scene takes 30 seconds and drops frames when
 * the tab is busy) and it produces WebM, which half the phones refuse to share. A frame sequence
 * encoded afterwards is exactly the video that was drawn, at exactly the frame count asked for.
 */

import { encodeFrames, type Phase } from "@/montage/engine";

import { drawScene } from "./draw";
import { frameOf, sceneById, type Scene } from "./scene";

export type EncodeOptions = {
  sceneId: string;
  seconds: number;
  fps: number;
  width: number;
  height: number;
  knob: number;
  onProgress?: (fraction: number, phase: Phase) => void;
};

/** draws one frame of a scene into a fresh canvas at any size */
export function frameCanvas(scene: Scene, t: number, width: number, height: number, knob: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser gave no canvas to draw the video on.");
  drawScene(context, scene.draw(t, frameOf(width, height), knob), width, height);
  return canvas;
}

export async function encodeScene(options: EncodeOptions): Promise<{ blob: Blob; frames: number; ms: number }> {
  const scene = sceneById(options.sceneId);
  const started = performance.now();
  const frames = Math.max(1, Math.round(options.seconds * options.fps));
  const blob = await encodeFrames(
    frames,
    (index) =>
      new Promise<Blob>((resolve, reject) => {
        /* the scene loops: the export is `seconds` long whatever the scene's own length */
        const t = ((index / options.fps) % scene.seconds + scene.seconds) % scene.seconds;
        frameCanvas(scene, t, options.width, options.height, options.knob).toBlob(
          (made) => (made ? resolve(made) : reject(new Error("A frame could not be read back."))),
          "image/jpeg",
          0.94,
        );
      }),
    options.fps,
    (phase, fraction) => options.onProgress?.(fraction, phase),
  );
  return { blob, frames, ms: Math.round(performance.now() - started) };
}
