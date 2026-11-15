"use client";

import { useEffect, useRef, useState } from "react";

import { clipAt, type Clip, type Settings } from "@/montage/types";

/* ── les trois scopes ─────────────────────────────────────────────────────────────────────────────
 *
 * Un waveform, un vectorscope et un histogramme — comme dans un moniteur de montage. La règle de la
 * maison : **rien de décoratif**. Ces trois dessins ne sont pas une image de fond trouvée sur le web :
 * ils sont calculés, à chaque arrêt de la tête de lecture, sur les pixels de la vraie image du film.
 *
 * Le chemin : on prend le plan sous la tête de lecture (`clipAt`), on décode cette image-là dans un
 * canvas hors écran de 160 × 90, on lit les pixels une fois, et les trois dessins sortent de ce
 * `ImageData` unique. Un seul décodage pour trois scopes ; rien n'est envoyé nulle part.
 *
 * Coût : un décodage par arrêt, pas un par image — la tête de lecture bouge 60 fois par seconde
 * pendant la lecture, et redécoder à chaque image ferait ramer un téléphone. Pendant la lecture on
 * s'abstient (les scopes se remettent à jour dès qu'on s'arrête), exactement comme un moniteur qui
 * saute des images quand il n'a pas le temps.
 */

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

const SAMPLE_W = 160;
const SAMPLE_H = 90;

async function readFrame(clip: Clip, local: number): Promise<Pixels | null> {
  try {
    const image = clip.kind === "image"
      ? await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error("image"));
          element.src = clip.src;
        })
      : await new Promise<HTMLVideoElement>((resolve, reject) => {
          const element = document.createElement("video");
          element.muted = true;
          element.playsInline = true;
          element.preload = "auto";
          element.src = clip.src;
          const timer = setTimeout(() => reject(new Error("timeout")), 12_000);
          element.onerror = () => reject(new Error("video"));
          element.onloadeddata = () => {
            element.currentTime = Math.max(0, Math.min(local, (element.duration || local) - 0.05));
          };
          element.onseeked = () => {
            clearTimeout(timer);
            resolve(element);
          };
        });

    const source = image as HTMLVideoElement | HTMLImageElement;
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(source, 0, 0, SAMPLE_W, SAMPLE_H);
    const pixels = context.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
    return { data: pixels.data, width: SAMPLE_W, height: SAMPLE_H };
  } catch {
    return null;
  }
}

/** le luma d'un pixel (Rec. 709, comme le rendu) */
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function clear(canvas: HTMLCanvasElement | null, color = "rgba(0,0,0,0.55)") {
  const context = canvas?.getContext("2d");
  if (!canvas || !context) return null;
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return context;
}

/* ── le waveform (luma) : l'image écrasée par colonne ─────────────────────────────────────────── */
function drawWaveform(canvas: HTMLCanvasElement | null, pixels: Pixels) {
  const context = clear(canvas);
  if (!canvas || !context) return;
  const { data, width, height } = pixels;
  context.fillStyle = "rgba(209,254,23,0.85)";
  for (let x = 0; x < canvas.width; x += 1) {
    /* chaque colonne du dessin ramasse une colonne de l'image */
    const column = Math.min(width - 1, Math.floor((x / canvas.width) * width));
    const seen = new Uint8Array(canvas.height);
    for (let y = 0; y < height; y += 1) {
      const at = (y * width + column) * 4;
      const value = luma(data[at]!, data[at + 1]!, data[at + 2]!) / 255;
      const target = Math.round((1 - value) * (canvas.height - 1));
      seen[target] = Math.min(255, seen[target]! + 90);
    }
    for (let y = 0; y < canvas.height; y += 1) {
      if (!seen[y]) continue;
      context.globalAlpha = seen[y]! / 255;
      context.fillRect(x, y, 1, 1);
    }
  }
  context.globalAlpha = 1;
  /* les deux traits de repère : noir et blanc */
  context.strokeStyle = "rgba(255,255,255,0.16)";
  context.beginPath();
  context.moveTo(0, canvas.height - 1);
  context.lineTo(canvas.width, canvas.height - 1);
  context.stroke();
}

/* ── le vectorscope : la teinte et la saturation, loin du centre = vif ────────────────────────── */
function drawVector(canvas: HTMLCanvasElement | null, pixels: Pixels) {
  const context = clear(canvas);
  if (!canvas || !context) return;
  const { data, width, height } = pixels;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  context.strokeStyle = "rgba(255,255,255,0.14)";
  context.beginPath();
  context.arc(cx, cy, Math.min(cx, cy) - 2, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.moveTo(cx, 2);
  context.lineTo(cx, canvas.height - 2);
  context.moveTo(2, cy);
  context.lineTo(canvas.width - 2, cy);
  context.stroke();
  context.fillStyle = "rgba(209,254,23,0.8)";
  const reach = Math.min(cx, cy) - 3;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const at = (y * width + x) * 4;
      const r = data[at]! / 255;
      const g = data[at + 1]! / 255;
      const b = data[at + 2]! / 255;
      /* YUV, la même famille de calcul que le chroma du rendu */
      const u = -0.169 * r - 0.331 * g + 0.5 * b;
      const v = 0.5 * r - 0.419 * g - 0.081 * b;
      const px = cx + u * reach * 2;
      const py = cy - v * reach * 2;
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
      context.globalAlpha = 0.5;
      context.fillRect(px, py, 1.4, 1.4);
    }
  }
  context.globalAlpha = 1;
}

/* ── l'histogramme : trois courbes, rouge, vert, bleu ─────────────────────────────────────────── */
function drawHistogram(canvas: HTMLCanvasElement | null, pixels: Pixels) {
  const context = clear(canvas);
  if (!canvas || !context) return;
  const { data } = pixels;
  const bins = 64;
  const red = new Array<number>(bins).fill(0);
  const green = new Array<number>(bins).fill(0);
  const blue = new Array<number>(bins).fill(0);
  for (let at = 0; at < data.length; at += 4) {
    red[Math.min(bins - 1, data[at]! >> 2)]! += 1;
    green[Math.min(bins - 1, data[at + 1]! >> 2)]! += 1;
    blue[Math.min(bins - 1, data[at + 2]! >> 2)]! += 1;
  }
  const peak = Math.max(1, ...red, ...green, ...blue);
  const curves: [number[], string][] = [
    [red, "rgba(255,92,92,0.85)"],
    [green, "rgba(120,240,150,0.85)"],
    [blue, "rgba(110,160,255,0.9)"],
  ];
  context.globalCompositeOperation = "screen";
  for (const [values, color] of curves) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, canvas.height);
    values.forEach((value, index) => {
      const x = (index / (bins - 1)) * canvas.width;
      /* racine carrée : sans ça, un aplat (une seule barre énorme) écrase tout le reste */
      const y = canvas.height - Math.sqrt(value / peak) * (canvas.height - 2);
      context.lineTo(x, y);
    });
    context.lineTo(canvas.width, canvas.height);
    context.closePath();
    context.fill();
  }
  context.globalCompositeOperation = "source-over";
}

export function MontageScopes({ clips, pos, settings }: { clips: Clip[]; pos: number; settings: Settings }) {
  const wave = useRef<HTMLCanvasElement | null>(null);
  const vector = useRef<HTMLCanvasElement | null>(null);
  const hist = useRef<HTMLCanvasElement | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        const at = clipAt(clips, pos);
        if (!at) {
          setNote("no picture to read");
          clear(wave.current);
          clear(vector.current);
          clear(hist.current);
          return;
        }
        const pixels = await readFrame(at.clip, at.local);
        if (cancelled) return;
        if (!pixels) {
          setNote("this frame could not be read");
          return;
        }
        setNote("");
        drawWaveform(wave.current, pixels);
        drawVector(vector.current, pixels);
        drawHistogram(hist.current, pixels);
      })();
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    /* `settings` n'entre pas dans le calcul des pixels : seule l'image compte */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, pos]);

  return (
    <div className="mte-scopes" aria-label="Video scopes">
      <div className="mte-scope">
        <span className="mte-scope-name">
          Waveform <em>luma</em>
        </span>
        <canvas ref={wave} width={176} height={72} aria-hidden />
      </div>
      <div className="mte-scope">
        <span className="mte-scope-name">
          Vectorscope <em>chroma</em>
        </span>
        <canvas ref={vector} width={176} height={72} aria-hidden />
      </div>
      <div className="mte-scope">
        <span className="mte-scope-name">
          Histogram <em>RGB</em>
        </span>
        <canvas ref={hist} width={176} height={72} aria-hidden />
      </div>
      <p className="mte-scope-note">
        {note || `Read from the frame at ${settings.ratio} · ${settings.quality} — computed here, never uploaded.`}
      </p>
    </div>
  );
}
