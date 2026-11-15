/* The renderer: a list of drawing primitives, at 60 frames a second, on one canvas.
 *
 * Nothing here knows what a scene is about — that is the point of keeping the two apart: the same
 * renderer draws the preview you watch and the frames that go into the MP4, so what you see on the
 * page is exactly what lands in the file.
 */

import { INK, type Prim } from "./scene";

const FONT = 'ui-sans-serif, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", sans-serif';

export function drawScene(context: CanvasRenderingContext2D, prims: Prim[], w: number, h: number, background = "#08090a") {
  context.save();
  context.scale(w / context.canvas.width, h / context.canvas.height);
  const cw = context.canvas.width;
  const ch = context.canvas.height;
  context.fillStyle = background;
  context.fillRect(0, 0, cw, ch);

  /* a faint grid, so a scene that moves has something to move against */
  context.strokeStyle = "rgba(255,255,255,0.035)";
  context.lineWidth = 1;
  const step = ch / 12;
  context.beginPath();
  for (let x = 0; x < cw; x += step) {
    context.moveTo(x, 0);
    context.lineTo(x, ch);
  }
  for (let y = 0; y < ch; y += step) {
    context.moveTo(0, y);
    context.lineTo(cw, y);
  }
  context.stroke();

  for (const prim of prims) {
    context.globalAlpha = prim.alpha ?? 1;
    switch (prim.k) {
      case "line": {
        context.strokeStyle = prim.color ?? INK;
        context.lineWidth = prim.w ?? 1.5;
        context.setLineDash(prim.dash ?? []);
        context.beginPath();
        context.moveTo(prim.x1, prim.y1);
        context.lineTo(prim.x2, prim.y2);
        context.stroke();
        context.setLineDash([]);
        break;
      }
      case "path": {
        if (!prim.pts.length) break;
        context.beginPath();
        context.moveTo(prim.pts[0]![0], prim.pts[0]![1]);
        for (let i = 1; i < prim.pts.length; i++) context.lineTo(prim.pts[i]![0], prim.pts[i]![1]);
        if (prim.closed) context.closePath();
        if (prim.fill) {
          context.fillStyle = prim.fill;
          context.fill();
        }
        if (prim.color !== "none") {
          context.strokeStyle = prim.color ?? INK;
          context.lineWidth = prim.w ?? 2;
          context.lineJoin = "round";
          context.lineCap = "round";
          context.stroke();
        }
        break;
      }
      case "rect": {
        if (prim.fill) {
          context.fillStyle = prim.fill;
          context.fillRect(prim.x, prim.y, prim.w, prim.h);
        }
        if (prim.color) {
          context.strokeStyle = prim.color;
          context.lineWidth = 1;
          context.strokeRect(prim.x, prim.y, prim.w, prim.h);
        }
        break;
      }
      case "circle": {
        context.beginPath();
        context.arc(prim.cx, prim.cy, Math.max(0.4, prim.r), 0, Math.PI * 2);
        if (prim.fill) {
          context.fillStyle = prim.fill;
          context.fill();
        }
        if (prim.color) {
          context.strokeStyle = prim.color;
          context.lineWidth = prim.w ?? 1.4;
          context.stroke();
        }
        break;
      }
      case "dot": {
        context.beginPath();
        context.arc(prim.cx, prim.cy, prim.r ?? 4, 0, Math.PI * 2);
        context.fillStyle = prim.color ?? INK;
        context.fill();
        break;
      }
      case "text": {
        context.fillStyle = prim.color ?? INK;
        context.font = `${prim.weight ?? 500} ${prim.size ?? 14}px ${FONT}`;
        context.textAlign = prim.align ?? "left";
        context.textBaseline = "middle";
        context.fillText(prim.s, prim.x, prim.y);
        break;
      }
    }
  }
  context.restore();
  context.globalAlpha = 1;
}
