/* Video and film: the picture side, repeated over time.
 *
 * A deepfake is a face replaced frame after frame, so its tells are not only in one frame — they are
 * in the *difference* between frames. This file samples the file (eight stills spread evenly), runs
 * the same six picture measurements on each, and then measures the two things a swap disturbs in
 * time: the frame-to-frame flicker around a replaced face, and the fact that a re-encoded region
 * changes its compression behaviour from one second to the next.
 *
 * The voice of the same file is analysed separately (audio.ts) — a video with a cloned voice carries
 * two stories, and the report keeps them apart.
 */

import { factsOfImage, heatmapOf, imageSignals } from "./image";
import { between, pct, round, type Signal, verdictOf, type Verdict_ } from "./types";

export type FrameSample = {
  at: number;
  brightness: number;
  score: number;
  heat: string;
  thumb: string;
};

export type VideoFacts = {
  seconds: number;
  width: number;
  height: number;
  frames: FrameSample[];
  flicker: number;
  elaDrift: number;
  visual: Verdict_;
};

function canvasOf(bitmap: ImageBitmap | HTMLVideoElement): HTMLCanvasElement {
  const width = "videoWidth" in bitmap ? bitmap.videoWidth : bitmap.width;
  const height = "videoHeight" in bitmap ? bitmap.videoHeight : bitmap.height;
  const scale = Math.min(1, 720 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(width * scale));
  canvas.height = Math.max(8, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      resolve();
    };
    video.addEventListener("seeked", finish);
    setTimeout(finish, 4000);
    try {
      video.currentTime = Math.min(Math.max(0, time), Math.max(0, (video.duration || 1) - 0.05));
    } catch (error) {
      reject(error);
    }
  });
}

export async function factsOfVideo(file: File | Blob, count = 8): Promise<{ facts: VideoFacts; signals: Signal[] }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("This browser cannot read that video."));
    setTimeout(() => resolve(), 8000);
  });
  const seconds = Number.isFinite(video.duration) ? video.duration : 0;
  const frames: FrameSample[] = [];
  const brightness: number[] = [];
  const scores: number[] = [];
  const elas: number[] = [];

  try {
    for (let i = 0; i < count; i++) {
      const at = seconds ? (seconds * i) / count + seconds / (count * 2) : i;
      await seek(video, at);
      const canvas = canvasOf(video);
      const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      let sum = 0;
      for (let p = 0; p < data.data.length; p += 4) {
        sum += 0.299 * data.data[p]! + 0.587 * data.data[p + 1]! + 0.114 * data.data[p + 2]!;
      }
      const lum = sum / (data.data.length / 4);
      brightness.push(lum);

      const facts = await factsOfImage(canvas);
      const signals = imageSignals(facts);
      const verdict = verdictOf(signals);
      scores.push(verdict.score);
      elas.push(facts.elaP99 / Math.max(0.02, facts.elaMedian));

      const thumb = document.createElement("canvas");
      thumb.width = 160;
      thumb.height = Math.round((160 * canvas.height) / canvas.width);
      thumb.getContext("2d")!.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      frames.push({
        at: round(at, 2),
        brightness: lum,
        score: verdict.score,
        heat: heatmapOf(facts, canvas),
        thumb: thumb.toDataURL("image/jpeg", 0.7),
      });
    }
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }

  /* flicker: a still scene that changes brightness a little every frame is a scene where something
     was composited; a real handheld shot changes too, so the threshold is generous */
  let flicker = 0;
  for (let i = 1; i < brightness.length; i++) flicker += Math.abs(brightness[i]! - brightness[i - 1]!);
  flicker = brightness.length > 1 ? flicker / (brightness.length - 1) : 0;

  /* compression behaviour that jumps from frame to frame: two sources cut together */
  let elaDrift = 0;
  for (let i = 1; i < elas.length; i++) elaDrift += Math.abs(elas[i]! - elas[i - 1]!);
  elaDrift = elas.length > 1 ? elaDrift / (elas.length - 1) : 0;

  const meanFrame = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  const worstFrame = Math.max(...scores, 0);
  const spread = Math.max(...scores, 0) - Math.min(...scores, 0);

  const signals: Signal[] = [
    {
      id: "frames",
      label: "Images de la vidéo",
      measures: `${frames.length} images réparties sur ${round(seconds, 1)} s, chacune passée aux six mesures de photo`,
      value: `moyenne ${Math.round(meanFrame)} / 100 · pire image ${Math.round(worstFrame)}`,
      reading:
        worstFrame >= 55
          ? "Au moins une image porte plusieurs marques de retouche. Regardez la vignette marquée : c'est là que la machine a vu quelque chose."
          : "Aucune image ne sort du lot : le visage se comporte comme le reste du décor, image après image.",
      indicator: between(meanFrame, 20, 70) * 0.7 + between(worstFrame, 35, 85) * 0.3,
      weight: 0.4,
      caveat: "Une vidéo déjà compressée (WhatsApp, TikTok) monte ces mesures sans qu'il y ait de trucage.",
    },
    {
      id: "spread",
      label: "Écart entre les images",
      measures: "l'écart de score entre l'image la plus propre et la plus sale",
      value: `${Math.round(spread)} points d'écart`,
      reading:
        spread > 38
          ? "Une partie de la vidéo se comporte très différemment du reste : un plan inséré, un visage traité, ou un changement de source."
          : "La vidéo est homogène : une seule source, un seul traitement.",
      indicator: between(spread, 18, 55),
      weight: 0.2,
      caveat: "Un changement de lumière ou de décor dans le plan fait exactement ça, sans trucage.",
    },
    {
      id: "flicker",
      label: "Scintillement",
      measures: "la variation de luminosité d'une image à l'autre",
      value: `${round(flicker, 2)} niveaux par image`,
      reading:
        flicker > 6
          ? "La luminosité saute d'une image à l'autre : c'est ce qu'on voit autour d'un visage recollé, ou d'un montage de plans courts."
          : "La lumière est stable d'une image à l'autre.",
      indicator: between(flicker, 4, 14),
      weight: 0.2,
      caveat: "Une caméra à la main, une lumière qui clignote, un stroboscope : ce signal monte très facilement.",
    },
    {
      id: "ela-drift",
      label: "Compression qui saute",
      measures: "la façon dont la recompression se comporte d'une image à la suivante",
      value: `${round(elaDrift, 2)} d'écart moyen`,
      reading:
        elaDrift > 1.1
          ? "La compression ne se comporte pas pareil tout au long : deux morceaux de vidéo assemblés, ou une zone réencodée séparément."
          : "La compression est continue : le fichier est passé une fois, d'un bout à l'autre.",
      indicator: between(elaDrift, 0.5, 2),
      weight: 0.2,
      caveat: "Un export à débit variable, ou un plan qui change de texture, produit le même effet.",
    },
  ];

  return {
    facts: { seconds, width: video.videoWidth, height: video.videoHeight, frames, flicker, elaDrift, visual: verdictOf(signals) },
    signals,
  };
}

export function videoNote(facts: VideoFacts): string {
  return `${facts.width} × ${facts.height} · ${round(facts.seconds, 1)} s · ${facts.frames.length} images lues · scintillement ${round(facts.flicker, 2)} · ${pct(facts.visual.score / 100, 0)} de suspicion sur l'image`;
}
