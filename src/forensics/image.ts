/* The picture side of /verify: six measurements, all of them arithmetic on the pixels.
 *
 * A face-swap, a cut-and-paste face, a region invented by a model and blended in — each of them
 * arrives on a picture that was compressed at least once, and each of them disturbs something
 * measurable: the local re-compression error (ELA), the character of the sensor noise, the 8×8 grid
 * of the JPEG, the sharpeness of the high frequencies, the relation between the colour channels.
 *
 * These are the signals forensic examiners have used for twenty years — they are not a neural net,
 * and this file says so in every caveat. A clean file from a modern phone flags nothing; a file that
 * went through WhatsApp flags half of it. The reading, not the number, is the honest part.
 */

import { between, pct, round, type Signal } from "./types";

export type ImageFacts = {
  width: number;
  height: number;
  /** per 8×8 block: the mean colour distance after a second compression at quality 90 */
  ela: number[];
  /** per 8×8 block: the standard deviation of the Laplacian residual (the sensor noise) */
  noise: number[];
  cols: number;
  rows: number;
  elaP99: number;
  elaMedian: number;
  elaOutliers: number;
  /** the biggest group of neighbouring blocks that recompress differently, and where it is */
  elaCluster: number;
  elaClusterBox: [number, number, number, number] | null;
  noiseCluster: number;
  elaBlocksTotal: number;
  noiseBlocksTotal: number;
  noiseMedian: number;
  noiseOutliers: number;
  gridRatio: number;
  detail: number;
  chroma: number;
  clipping: number;
};

const MAX_SIDE = 900;

/** shrink to something a phone can chew through in a second, keeping the aspect */
export function fitCanvas(bitmap: ImageBitmap, max = MAX_SIDE): HTMLCanvasElement {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(bitmap.width * scale));
  canvas.height = Math.max(8, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser gave no canvas to read the picture with.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function pixels(canvas: HTMLCanvasElement): ImageData {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser gave no canvas to read the picture with.");
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function luma(data: ImageData): Float32Array {
  const out = new Float32Array(data.width * data.height);
  for (let i = 0, p = 0; i < data.data.length; i += 4, p++) {
    out[p] = 0.299 * data.data[i]! + 0.587 * data.data[i + 1]! + 0.114 * data.data[i + 2]!;
  }
  return out;
}

/** the second derivative: edges stay, flat areas go to zero, and the size of what is left is noise */
function laplacian(l: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(l.length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      out[p] = Math.abs(4 * l[p]! - l[p - 1]! - l[p + 1]! - l[p - width]! - l[p + width]!);
    }
  }
  return out;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

/** the re-compression pass: what a JPEG at quality 90 keeps that the file no longer had */
export async function elaMap(canvas: HTMLCanvasElement): Promise<Float32Array> {
  const url = canvas.toDataURL("image/jpeg", 0.9);
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const second = document.createElement("canvas");
  second.width = canvas.width;
  second.height = canvas.height;
  const context = second.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0);
  const after = context.getImageData(0, 0, second.width, second.height);
  const before = pixels(canvas);
  const out = new Float32Array(before.width * before.height);
  for (let i = 0, p = 0; i < before.data.length; i += 4, p++) {
    const dr = before.data[i]! - after.data[i]!;
    const dg = before.data[i + 1]! - after.data[i + 1]!;
    const db = before.data[i + 2]! - after.data[i + 2]!;
    out[p] = (Math.abs(dr) + Math.abs(dg) + Math.abs(db)) / 3;
  }
  return out;
}

/** fold a per-pixel map into 8×8 blocks, so a pasted region is a few blocks, not a storm of pixels */
function toBlocks(map: Float32Array, width: number, height: number, size = 8) {
  const cols = Math.max(1, Math.floor(width / size));
  const rows = Math.max(1, Math.floor(height / size));
  const blocks: number[] = [];
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      let sum = 0;
      for (let y = 0; y < size; y++) {
        const row = (by * size + y) * width + bx * size;
        for (let x = 0; x < size; x++) sum += map[row + x] ?? 0;
      }
      blocks.push(sum / (size * size));
    }
  }
  return { blocks, cols, rows };
}

/** neighbouring blocks that stand out together: a pasted face is one compact cluster, a sky is scattered */
function clusters(flags: boolean[], cols: number, rows: number): { size: number; x0: number; y0: number; x1: number; y1: number }[] {
  const seen = new Uint8Array(flags.length);
  const found: { size: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let i = 0; i < flags.length; i++) {
    if (!flags[i] || seen[i]) continue;
    let size = 0;
    let x0 = cols;
    let y0 = rows;
    let x1 = 0;
    let y1 = 0;
    const queue = [i];
    seen[i] = 1;
    while (queue.length) {
      const index = queue.pop()!;
      const x = index % cols;
      const y = Math.floor(index / cols);
      size++;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const next = ny * cols + nx;
          if (flags[next] && !seen[next]) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }
    }
    found.push({ size, x0, y0, x1, y1 });
  }
  return found.sort((a, b) => b.size - a.size);
}

export async function factsOfImage(canvas: HTMLCanvasElement): Promise<ImageFacts> {
  const data = pixels(canvas);
  const { width, height } = data;
  const l = luma(data);
  const lap = laplacian(l, width, height);

  const ela = await elaMap(canvas);
  const elaBlocks = toBlocks(ela, width, height);
  const noiseBlocks = toBlocks(lap, width, height);

  const elaP99 = quantile(elaBlocks.blocks, 0.98);
  const elaMedian = median(elaBlocks.blocks);
  const noiseMedian = median(noiseBlocks.blocks);
  const elaOutliers = elaBlocks.blocks.filter((value) => value > elaMedian * 2.5 + 1.5).length / elaBlocks.blocks.length;
  const noiseOutliers =
    noiseBlocks.blocks.filter((value) => value > noiseMedian * 2.6 || value < noiseMedian / 2.6).length /
    noiseBlocks.blocks.length;

  /* the 8×8 grid a JPEG lives on: energy across the block boundaries against the rest */
  let edge = 0;
  let edgeN = 0;
  let inner = 0;
  let innerN = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const d = Math.abs(l[y * width + x]! - l[y * width + x - 1]!);
      if (x % 8 === 0) {
        edge += d;
        edgeN++;
      } else {
        inner += d;
        innerN++;
      }
    }
  }
  const gridRatio = innerN && edgeN ? edge / edgeN / (inner / innerN) : 1;

  /* how much detail there is at all: a picture upscaled from small, or smoothed by a generator, has little */
  let detail = 0;
  let count = 0;
  for (let p = 0; p < lap.length; p++) {
    if (l[p]! < 8 || l[p]! > 247) continue;
    detail += lap[p]!;
    count++;
  }
  detail = count ? detail / count : 0;

  /* the colour channels should move together on a photograph */
  let sr = 0;
  let sg = 0;
  let srr = 0;
  let sgg = 0;
  let srg = 0;
  const n = width * height;
  for (let i = 0; i < data.data.length; i += 4) {
    const r = data.data[i]!;
    const g = data.data[i + 1]!;
    sr += r;
    sg += g;
    srr += r * r;
    sgg += g * g;
    srg += r * g;
  }
  const cov = srg / n - (sr / n) * (sg / n);
  const varR = srr / n - (sr / n) ** 2;
  const varG = sgg / n - (sg / n) ** 2;
  const chroma = varR > 0 && varG > 0 ? cov / Math.sqrt(varR * varG) : 1;

  let clipped = 0;
  for (let i = 0; i < data.data.length; i += 4) {
    if (data.data[i] === 0 || data.data[i] === 255 || data.data[i + 1] === 0 || data.data[i + 1] === 255) clipped++;
  }

  /* The grain and the detail of a picture are tied: a flat sky is smooth and quiet, grass is busy and
     grainy. Fit that relation over the whole image, then look at who disagrees with it — a face taken
     from another photo brings its own ISO and lands far off the line. That is the PRNU-lite idea,
     without the sensor fingerprint. */
  const detailBlocks: number[] = [];
  for (let by = 0; by < noiseBlocks.rows; by++) {
    for (let bx = 0; bx < noiseBlocks.cols; bx++) {
      let sum = 0;
      let count = 0;
      for (let y = 0; y < 8; y++) {
        const row = (by * 8 + y) * width + bx * 8;
        for (let x = 1; x < 8; x++) {
          const here = row + x;
          if (here >= lap.length) continue;
          sum += Math.abs(l[here]! - l[here - 1]!) + Math.abs(l[here]! - l[here - width]!);
          count++;
        }
      }
      detailBlocks.push(count ? sum / count : 0);
    }
  }
  const blocks = Math.max(1, detailBlocks.length);
  const meanX = detailBlocks.reduce((a, b) => a + b, 0) / blocks;
  const meanY = noiseBlocks.blocks.reduce((a, b) => a + b, 0) / blocks;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < blocks; i++) {
    sxy += (detailBlocks[i]! - meanX) * (noiseBlocks.blocks[i]! - meanY);
    sxx += (detailBlocks[i]! - meanX) ** 2;
  }
  const slope = sxx > 1e-9 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  const residuals = noiseBlocks.blocks.map((value, index) => value - (intercept + slope * (detailBlocks[index] ?? 0)));
  const sortedResiduals = [...residuals].sort((a, b) => a - b);
  const medianResidual = sortedResiduals[Math.floor(sortedResiduals.length / 2)] ?? 0;
  const madResidual =
    sortedResiduals.map((value) => Math.abs(value - medianResidual)).sort((a, b) => a - b)[
      Math.floor(sortedResiduals.length / 2)
    ] ?? 0.5;
  const robust = Math.max(0.35, madResidual * 1.4826 * 4);
  const noiseFlags = residuals.map((value) => Math.abs(value - medianResidual) > robust);

  const elaFlags = elaBlocks.blocks.map((value) => value > elaMedian * 2.5 + 1.5);
  const elaClusters = clusters(elaFlags, elaBlocks.cols, elaBlocks.rows);
  const noiseClusters = clusters(noiseFlags, noiseBlocks.cols, noiseBlocks.rows);

  return {
    width,
    height,
    elaCluster: elaClusters[0]?.size ?? 0,
    elaClusterBox: elaClusters[0] ? [elaClusters[0].x0, elaClusters[0].y0, elaClusters[0].x1, elaClusters[0].y1] : null,
    noiseCluster: noiseClusters[0]?.size ?? 0,
    elaBlocksTotal: elaBlocks.blocks.length,
    noiseBlocksTotal: noiseBlocks.blocks.length,
    ela: elaBlocks.blocks,
    noise: noiseBlocks.blocks,
    cols: elaBlocks.cols,
    rows: elaBlocks.rows,
    elaP99,
    elaMedian,
    elaOutliers,
    noiseMedian,
    noiseOutliers,
    gridRatio,
    detail,
    chroma,
    clipping: clipped / n,
  };
}

export function imageSignals(facts: ImageFacts): Signal[] {
  const locality = facts.elaMedian > 0.02 ? facts.elaP99 / facts.elaMedian : 1;
  const clusterShare = facts.elaBlocksTotal ? facts.elaCluster / facts.elaBlocksTotal : 0;
  const noiseClusterShare = facts.noiseBlocksTotal ? facts.noiseCluster / facts.noiseBlocksTotal : 0;

  return [
    {
      id: "ela",
      label: "Recompression locale",
      measures: "l'erreur d'une seconde compression, bloc par bloc (ELA)",
      value: `grappe de ${facts.elaCluster} blocs (${pct(clusterShare, 2)}) · pic / médiane ${round(locality, 1)}`,
      reading:
        clusterShare >= 0.012
          ? "Une zone compacte ne se recompresse pas comme le reste de la photo — la marque d'un collage, d'un visage posé, ou d'une retouche locale collée au-dessus."
          : "La photo réagit à une nouvelle compression de façon homogène : rien de compact n'a été ajouté après coup.",
      indicator: between(clusterShare, 0.004, 0.06) * 0.8 + between(locality, 3.2, 6.5) * 0.2,
      weight: 0.3,
      caveat: "Un texte ajouté, un logo, ou un fichier déjà retouché ailleurs donnent le même pic. Ça localise, ça n'accuse pas.",
    },
    {
      id: "noise",
      label: "Cohérence du bruit",
      measures: "le grain de l'image, comparé d'un bloc à l'autre",
      value: `grain médian ${round(facts.noiseMedian, 2)} · grappe de ${facts.noiseCluster} blocs (${pct(noiseClusterShare, 2)})`,
      reading:
        noiseClusterShare >= 0.02
          ? "Une zone continue ne suit plus la loi grain/détail du reste de la photo : elle vient d'ailleurs — un visage pris sur une autre image, une zone fabriquée puis fondue."
          : "Le grain suit partout la même loi par rapport au détail : une seule prise de vue, un seul appareil.",
      indicator: between(noiseClusterShare, 0.012, 0.12),
      weight: 0.25,
      caveat: "Un ciel lisse à côté d'herbe dense fait varier le grain naturellement. Sur une photo très texturée, ce signal ne dit rien.",
    },
    {
      id: "grid",
      label: "Grille JPEG",
      measures: "la force des frontières 8 × 8 du JPEG",
      value: `rapport ${round(facts.gridRatio, 2)} ×`,
      reading:
        facts.gridRatio > 1.25
          ? "La grille du JPEG est très marquée : l'image a été recompressée, souvent plusieurs fois (messagerie, capture, redimensionnement)."
          : "Pas de grille dominante : soit peu de compression, soit une compression propre.",
      indicator: between(facts.gridRatio, 1.2, 1.6) * 0.6,
      weight: 0.15,
      caveat: "Ce signal parle de l'histoire du fichier, pas de son contenu : WhatsApp et Telegram le font monter sans qu'il y ait de trucage.",
    },
    {
      id: "detail",
      label: "Netteté",
      measures: "la quantité de détail fin dans l'image",
      value: `${round(facts.detail, 2)} de contraste par pixel`,
      reading:
        facts.detail < 1.6
          ? "Très peu de détail : image agrandie, lissée, ou sortie d'un générateur puis remise à l'échelle."
          : "Le détail est celui d'une photo prise à sa taille.",
      indicator: between(2.6 - facts.detail, 0.2, 1.4) * 0.8,
      weight: 0.15,
      caveat: "Un portrait en intérieur, une peau lisse ou un flou d'arrière-plan volontaire donnent la même lecture. C'est un indice faible, et il est compté faible.",
    },
    {
      id: "chroma",
      label: "Cohérence des couleurs",
      measures: "la corrélation entre le rouge et le vert, canal par canal",
      value: `r = ${round(facts.chroma, 3)}`,
      reading:
        facts.chroma < 0.55
          ? "Les canaux ne se suivent plus : couleur recollée, désaturation locale, ou passage par un encodeur vidéo."
          : "Les canaux se suivent comme sur une photo naturelle.",
      indicator: between(0.75 - facts.chroma, 0.05, 0.3),
      weight: 0.1,
      caveat: "Une photo noir et blanc, un éclairage néon ou un filtre Instagram cassent cette corrélation sans trucage.",
    },
    {
      id: "clipping",
      label: "Zones brûlées",
      measures: "la part de pixels complètement blancs ou noirs",
      value: pct(facts.clipping, 2),
      reading:
        facts.clipping > 0.25
          ? "Beaucoup de pixels saturés : un recollage de visage y laisse souvent une ligne de contraste dure."
          : "Peu ou pas de zones brûlées.",
      indicator: between(facts.clipping, 0.18, 0.5),
      weight: 0.05,
      caveat: "Un ciel, une lampe, un contre-jour : la surexposition est normale et n'apprend rien sur un trucage.",
    },
  ];
}

/** A picture of what the two local signals saw, so the person can look where the machine looked. */
export function heatmapOf(facts: ImageFacts, canvas: HTMLCanvasElement): string {
  const cell = 8;
  const max = Math.max(...facts.ela, 0.001);
  const noiseMax = Math.max(...facts.noise, 0.001);
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const context = out.getContext("2d")!;
  context.drawImage(canvas, 0, 0);
  context.fillStyle = "rgba(6,8,4,0.55)";
  context.fillRect(0, 0, out.width, out.height);
  context.globalCompositeOperation = "lighter";
  for (let by = 0; by < facts.rows; by++) {
    for (let bx = 0; bx < facts.cols; bx++) {
      const index = by * facts.cols + bx;
      const ela = (facts.ela[index] ?? 0) / max;
      const noise = Math.abs((facts.noise[index] ?? 0) - facts.noiseMedian) / noiseMax;
      const heat = Math.min(1, ela * 0.75 + noise * 0.6);
      if (heat < 0.12) continue;
      context.fillStyle = `rgba(${Math.round(255 * Math.min(1, heat * 1.6))},${Math.round(220 * (1 - heat))},${Math.round(70 * (1 - heat))},${0.55 * heat + 0.2})`;
      context.fillRect(bx * cell, by * cell, cell, cell);
    }
  }
  return out.toDataURL("image/png");
}
