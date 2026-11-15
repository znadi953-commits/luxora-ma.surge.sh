/* The character, as one string of SVG.
 *
 * Why a string and not a canvas, a Lottie file or a sprite: the same drawing has to work in four
 * places that share nothing —
 *
 *   · the /agent chat, inside a React tree;
 *   · the /mascot gallery, ten states side by side;
 *   · a downloaded `.svg` a client can drop in a slide or an email;
 *   · a page rendered in a sandboxed iframe with no network at all.
 *
 * A canvas needs scripting in all four. An external image needs a request. This needs neither: it is
 * geometry, and the movement is CSS that travels inside the file.
 *
 * Three decisions that look like detail and are not:
 *
 *   UNIQUE IDS.  Every instance suffixes its gradient and clip ids with a hash of its own settings.
 *                Without that, ten mascots on one page share one gradient and nine of them silently
 *                take the tenth's colour — the classic SVG-in-a-list bug.
 *   NO FONT.     The Z is a polygon, the "?" is a path, the check is a path. A character made of
 *                `<text>` changes shape on every machine that has a different font, and disappears
 *                in an email client that refuses webfonts.
 *   RESTRAINT.   `prefers-reduced-motion` stops every animation. A status light that cannot be
 *                turned off is a bug for anyone with vestibular sensitivity — and the face still
 *                says what happened, because the state is drawn, not only moved.
 */

import { eyes, superellipsePath, zPath } from "./shape";
import { inkOf, colourFor, type Ink } from "./palette";
import { MOTION, STATE_TEXT, type MascotState } from "./states";

export type MascotOptions = {
  state?: MascotState;
  /** a provider name (gemini, groq, …), a tool name, or a hex colour */
  colour?: string;
  size?: number;
  /** what a screen reader says; defaults to the state's own words */
  label?: string;
};

const W = 200;
const H = 200;
const CX = 100;
const CY = 102;
const RX = 64;
const RY = 58;

function colourToInk(colour: string | undefined): Ink {
  const value = colour && colour.startsWith("#") ? colour : colourFor(colour);
  return inkOf(value);
}

/** A short, stable hash — the id suffix. */
export function idFor(parts: string): string {
  let hash = 2166136261;
  for (let i = 0; i < parts.length; i += 1) {
    hash ^= parts.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 7);
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** points of an ellipse, rotated — used for the orbit ring and its front half */
function ellipseArc(rx: number, ry: number, from: number, to: number, rotationDeg: number, cy = CY): string {
  const rot = (rotationDeg * Math.PI) / 180;
  const points: string[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i += 1) {
    const t = from + ((to - from) * i) / steps;
    const x = Math.cos(t) * rx;
    const y = Math.sin(t) * ry;
    const px = x * Math.cos(rot) - y * Math.sin(rot);
    const py = x * Math.sin(rot) + y * Math.cos(rot);
    points.push(`${i === 0 ? "M" : "L"}${(CX + px).toFixed(2)},${(cy + py).toFixed(2)}`);
  }
  return points.join(" ");
}

/** The face: eyes as two lenses, and the blush. State changes what the eyes are. */
function face(state: MascotState, ink: Ink, p: string): string {
  const { left, right, size } = eyes(RX, RY);
  const eye = (dx: number) => {
    const cx = CX + dx;
    const cy = CY + left.y;
    if (state === "dizzy") {
      /* a ring with a dot inside — the spiral, kept legible at 28px */
      return (
        `<circle cx="${cx}" cy="${cy}" r="${size * 0.62}" fill="none" stroke="${ink.deep}" stroke-width="${size * 0.34}"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${size * 0.18}" fill="${ink.deep}"/>`
      );
    }
    if (state === "hit") {
      /* squeezed shut: two short strokes meeting in a point */
      const w = size * 0.62;
      return `<path d="M${cx - w},${cy + w * 0.35} Q${cx},${cy - w * 0.75} ${cx + w},${cy + w * 0.35}" fill="none" stroke="${ink.deep}" stroke-width="${size * 0.3}" stroke-linecap="round"/>`;
    }
    return (
      `<ellipse cx="${cx}" cy="${cy}" rx="${size * 0.62}" ry="${size * 0.78}" fill="#141a22"/>` +
      `<ellipse cx="${cx - size * 0.16}" cy="${cy - size * 0.3}" rx="${size * 0.2}" ry="${size * 0.24}" fill="#ffffff" opacity="0.92"/>`
    );
  };
  const blush = (dx: number) =>
    `<ellipse cx="${CX + dx}" cy="${CY + RY * 0.24}" rx="${RX * 0.15}" ry="${RY * 0.085}" fill="#ff8fa3" opacity="0.5"/>`;

  return (
    `<g class="face">` +
    `<g class="eye" style="animation:${p}-blink 4.6s ease-in-out infinite; animation-delay:${blinkDelay(p)}s">${eye(state === "hit" ? 0 : left.x)}</g>` +
    `<g class="eye" style="animation:${p}-blink 4.6s ease-in-out infinite; animation-delay:${(blinkDelay(p) + 0.06).toFixed(2)}s">${eye(right.x)}</g>` +
    (state === "dizzy" || state === "error" ? "" : blush(-RX * 0.62) + blush(RX * 0.62)) +
    `</g>`
  );
}

/** The question mark above the head — a path, because no font travels with the file. */
function questionMark(fill: string): string {
  return (
    `<path d="M92,34 C92,24 100,18 109,18 C118,18 126,23 126,32 C126,42 118,45 112,49 C107,52 105,55 105,61" ` +
    `fill="none" stroke="${fill}" stroke-width="7" stroke-linecap="round"/>` +
    `<circle cx="105" cy="73" r="4.6" fill="${fill}"/>`
  );
}

function checkMark(fill: string): string {
  return `<path d="M84,40 L97,53 L119,29" fill="none" stroke="${fill}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Everything that sits outside the body, per state. */
function extras(state: MascotState, ink: Ink, p: string): string {
  const dot = (cx: number, cy: number, r: number, delay: number, fill: string) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" style="animation:${p}-pulse 1.4s ease-in-out infinite; animation-delay:${delay}s"/>`;

  switch (state) {
    case "think":
      return `<g class="above">${dot(74, 34, 5, 0, ink.deep)}${dot(94, 28, 6.2, 0.18, ink.deep)}${dot(116, 34, 5, 0.36, ink.deep)}</g>`;
    case "load":
      return (
        `<g class="above" style="animation:${p}-rise 1.5s ease-in-out infinite">` +
        `<path d="M100,20 L112,34 L104,34 L104,44 L96,44 L96,34 L88,34 Z" fill="${ink.deep}"/>` +
        `</g>` +
        `<g class="bar"><rect x="66" y="176" width="68" height="6" rx="3" fill="${ink.deep}" opacity="0.16"/>` +
        `<rect x="66" y="176" width="26" height="6" rx="3" fill="${ink.deep}" style="animation:${p}-fill 1.5s ease-in-out infinite"/></g>`
      );
    case "hit":
      return `<g class="above"><path d="M158,44 L172,30 M162,30 L172,30 L172,40" fill="none" stroke="${ink.deep}" stroke-width="3.4" stroke-linecap="round" style="animation:${p}-spark 0.42s ease-out 2"/></g>`;
    case "dizzy":
      return `<g class="above"><path d="M62,40 a10,6 0 1,0 0.1,0" fill="none" stroke="${ink.deep}" stroke-width="2.6" opacity="0.8"/><path d="M146,44 a8,5 0 1,0 0.1,0" fill="none" stroke="${ink.deep}" stroke-width="2.4" opacity="0.6"/></g>`;
    case "ask":
      return `<g class="above" style="animation:${p}-bob 1.8s ease-in-out infinite">${questionMark(ink.deep)}</g>`;
    case "error":
      return (
        `<g class="above">` +
        `<path d="M150,30 L164,44 M164,30 L150,44" stroke="#ff5d5d" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M36,30 L50,44 M50,30 L36,44" stroke="#ff5d5d" stroke-width="5" stroke-linecap="round" opacity="0.7"/>` +
        `</g>`
      );
    case "done":
      return `<g class="above" style="animation:${p}-pop 0.9s ease-out 1">${checkMark(ink.deep)}</g>`;
    case "party": {
      const dots = [
        [52, 46, 4.4],
        [148, 42, 5.2],
        [168, 84, 3.8],
        [32, 84, 4.6],
        [60, 160, 3.6],
        [140, 158, 4.2],
      ] as const;
      return `<g class="above">${dots
        .map(([cx, cy, r], index) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${index % 2 ? ink.deep : "#ffd166"}" style="animation:${p}-confetti 2s ease-in-out infinite; animation-delay:${index * 0.14}s"/>`)
        .join("")}</g>`;
    }
    default:
      return "";
  }
}

/**
 * When this instance blinks.
 *
 * Ten mascots that all start at 0s blink on the same frame, and a screenshot of the gallery catches
 * every one of them mid-blink — which is exactly what the first render did: eight dashes instead of
 * eyes. A per-instance offset, derived from the instance's own hash, keeps them independent and is
 * stable for a given file.
 */
function blinkDelay(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 4600;
  return Math.round((hash / 1000) * 100) / 100;
}

/** The movement, as CSS. Only the keyframes this state needs are written. */
function css(state: MascotState, p: string): string {
  const common = `
.${p} .eye{transform-box:fill-box;transform-origin:center}
@keyframes ${p}-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(0.08)}}
@keyframes ${p}-pulse{0%,100%{opacity:0.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}`;
  const byState: Record<MascotState, string> = {
    idle: `
@keyframes ${p}-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.025,0.985)}}`,
    think: `
@keyframes ${p}-tilt{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}`,
    work: `
@keyframes ${p}-dash{to{stroke-dashoffset:-64}}`,
    load: `
@keyframes ${p}-rise{0%{transform:translateY(6px);opacity:0}40%{opacity:1}100%{transform:translateY(-8px);opacity:0}}
@keyframes ${p}-fill{0%{width:26px}100%{width:68px}}`,
    hit: `
@keyframes ${p}-squash{0%{transform:scale(1,1)}35%{transform:scale(1.1,0.88)}70%{transform:scale(0.97,1.03)}100%{transform:scale(1,1)}}
@keyframes ${p}-spark{0%{opacity:0;transform:translate(0,0)}60%{opacity:1}100%{opacity:0;transform:translate(4px,-4px)}}`,
    dizzy: `
@keyframes ${p}-wobble{0%,100%{transform:rotate(-7deg) translateY(0)}50%{transform:rotate(7deg) translateY(-3px)}}`,
    ask: `
@keyframes ${p}-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}`,
    error: `
@keyframes ${p}-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}`,
    done: `
@keyframes ${p}-pop{0%{opacity:0;transform:scale(0.5)}60%{opacity:1;transform:scale(1.12)}100%{opacity:1;transform:scale(1)}}`,
    party: `
@keyframes ${p}-confetti{0%,100%{transform:translateY(0) scale(1);opacity:0.7}50%{transform:translateY(-7px) scale(1.2);opacity:1}}`,
  };
  const body: Record<MascotState, string> = {
    idle: `animation:${p}-breathe 3.8s ease-in-out infinite;`,
    think: `animation:${p}-tilt 2.6s ease-in-out infinite;`,
    work: ``,
    load: `animation:${p}-breathe 2.2s ease-in-out infinite;`,
    hit: `animation:${p}-squash 0.42s ease-out 2;`,
    dizzy: `animation:${p}-wobble 1.4s ease-in-out infinite;`,
    ask: `animation:${p}-breathe 2.4s ease-in-out infinite;`,
    error: `animation:${p}-shake 0.52s ease-in-out 2;`,
    done: `animation:${p}-pop 0.9s ease-out 1;`,
    party: `animation:${p}-breathe 0.9s ease-in-out infinite;`,
  };
  const ring = state === "work" ? `stroke-dasharray:34 30; animation:${p}-dash 2.4s linear infinite;` : "";
  return `${common}${byState[state]}
.${p} .body{transform-box:fill-box;transform-origin:center;${body[state]}}
.${p} .ring{${ring}}
@media (prefers-reduced-motion: reduce){.${p} *{animation:none!important}}`;
}

/** The whole character, as one SVG document. */
export function mascotSvg(options: MascotOptions = {}): string {
  const state = options.state ?? "idle";
  const size = Math.max(16, Math.min(1024, Math.round(options.size ?? 160)));
  const ink = colourToInk(options.colour);
  const p = `m${idFor(`${state}|${options.colour ?? "zin"}|${size}|${options.label ?? ""}`)}`;
  const name = options.label ?? `${STATE_TEXT[state].en} — Zin`;
  const body = superellipsePath(RX, RY);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${size}" height="${size}" class="mascot ${p}" role="img" aria-label="${esc(name)}" data-state="${state}">
<title>${esc(name)}</title>
<defs>
<linearGradient id="${p}-body" x1="0" y1="0" x2="0.25" y2="1">
<stop offset="0%" stop-color="${ink.from}"/><stop offset="62%" stop-color="${ink.to}"/><stop offset="100%" stop-color="${ink.to}"/>
</linearGradient>
<radialGradient id="${p}-glow" cx="50%" cy="50%" r="50%">
<stop offset="58%" stop-color="${ink.glow}" stop-opacity="0.42"/><stop offset="100%" stop-color="${ink.glow}" stop-opacity="0"/>
</radialGradient>
<clipPath id="${p}-clip"><path d="${body}" transform="translate(${CX},${CY})"/></clipPath>
</defs>
<style>${css(state, p)}</style>
<ellipse cx="${CX}" cy="${CY}" rx="${RX * 1.38}" ry="${RY * 1.4}" fill="url(#${p}-glow)"/>
<ellipse cx="${CX}" cy="${CY + RY + 14}" rx="${RX * 0.6}" ry="7" fill="#000" opacity="0.22"/>
<path class="ring" d="${ellipseArc(RX * 1.42, RY * 0.26, 0, Math.PI * 2, -8, CY + RY * 0.98)}" fill="none" stroke="${ink.deep}" stroke-width="3.2" stroke-linecap="round" opacity="0.45"/>
<g class="body">
<path d="${body}" transform="translate(${CX},${CY})" fill="url(#${p}-body)" stroke="${ink.deep}" stroke-opacity="0.22" stroke-width="1.6"/>
<g clip-path="url(#${p}-clip)">
<ellipse cx="${CX - RX * 0.36}" cy="${CY - RY * 0.56}" rx="${RX * 0.42}" ry="${RY * 0.26}" fill="#ffffff" opacity="0.42" transform="rotate(-22 ${CX - RX * 0.34} ${CY - RY * 0.52})"/>
<ellipse cx="${CX + RX * 0.5}" cy="${CY + RY * 0.62}" rx="${RX * 0.42}" ry="${RY * 0.3}" fill="${ink.deep}" opacity="0.07"/>
</g>
${face(state, ink, p)}
<path d="${zPath(27)}" transform="translate(${CX},${CY + RY * 0.47})" fill="${ink.deep}" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.1" stroke-linejoin="round"/>
</g>
<path d="${ellipseArc(RX * 1.42, RY * 0.26, 0, Math.PI, -8, CY + RY * 0.98)}" fill="none" stroke="${ink.deep}" stroke-width="3.2" stroke-linecap="round" opacity="0.8"/>
${extras(state, ink, p)}
</svg>`;
}

/** A data URI, for a CSS background, a markdown image or an email. */
export function mascotDataUri(options: MascotOptions = {}): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mascotSvg(options))}`;
}

/** The motion a state uses — re-exported so the gallery can print it next to the character. */
export function motionOf(state: MascotState): { id: string; ms: number; what: string } {
  return MOTION[state];
}
