/* The shape of the character, as mathematics.
 *
 * Mochi — the mascot in the piece the owner sent — is not a video and not a sprite sheet. It is a
 * superellipse drawn with code:
 *
 *     |x / rx|^n + |y / ry|^n = 1        with n = 2.7
 *
 * n = 2 is an ellipse ("too round"), n → ∞ is a rectangle ("too square"), and 2.7 is the value that
 * makes a body that reads as a soft cushion. The published build notes show the three rejected
 * variants next to the chosen one, which is the useful part: the number was picked by looking, and
 * then frozen.
 *
 * Everything below is that one formula and the glyph on its chest. No font, no image, no canvas —
 * a path string, so the same drawing works in a page, in an email, in a slide, and as a file on a
 * machine with no network.
 */

/** The squircle exponent. 2 is an ellipse, ∞ is a rectangle, 2.7 is the cushion. */
export const SQUIRCLE_N = 2.7;

/** How many straight segments approximate the curve. 144 keeps the edge visibly smooth at 512px. */
export const CURVE_STEPS = 144;

export type Point = { x: number; y: number };

/**
 * One point on the superellipse.
 *
 * |cos|^(2/n) is the whole trick: raising a cosine to a power below 1 pulls the curve outward from the
 * circle towards the corner, which is exactly the "not round, not square" look.
 */
export function superellipsePoint(t: number, rx: number, ry: number, n = SQUIRCLE_N): Point {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const e = 2 / n;
  return {
    x: Math.sign(c) * Math.pow(Math.abs(c), e) * rx,
    y: Math.sign(s) * Math.pow(Math.abs(s), e) * ry,
  };
}

/** The body, as a closed SVG path centred on (0,0). */
export function superellipsePath(rx: number, ry: number, n = SQUIRCLE_N, steps = CURVE_STEPS): string {
  const parts: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const point = superellipsePoint(t, rx, ry, n);
    parts.push(`${i === 0 ? "M" : "L"}${round(point.x)},${round(point.y)}`);
  }
  return `${parts.join(" ")} Z`;
}

/** The same curve as a list of points — what the audit checks against the formula. */
export function superellipseRing(rx: number, ry: number, n = SQUIRCLE_N, steps = CURVE_STEPS): Point[] {
  return Array.from({ length: steps }, (_, i) => superellipsePoint((i / steps) * Math.PI * 2, rx, ry, n));
}

/** How far the outline reaches on each axis — the body's bounding box, used to keep things inside. */
export function boundsOf(rx: number, ry: number, n = SQUIRCLE_N): { halfWidth: number; halfHeight: number } {
  const ring = superellipseRing(rx, ry, n);
  return {
    halfWidth: Math.max(...ring.map((p) => Math.abs(p.x))),
    halfHeight: Math.max(...ring.map((p) => Math.abs(p.y))),
  };
}

/* ── the letter ────────────────────────────────────────────────────────────────────────────────
 *
 * The chest mark. It is Zin's Z, not a smile and not a dot: a client looking at three of these in one
 * screenshot has to know whose they are without reading a caption.
 *
 * Drawn as a closed polygon in a 100 × 100 box, so it is a real glyph at any size, with no font
 * loaded and nothing to fall back to. Three strokes: the top bar, the diagonal, the bottom bar.
 */
const Z_OUTLINE: [number, number][] = [
  [20, 16],
  [80, 16],
  [80, 34],
  [46, 70],
  [80, 70],
  [80, 84],
  [20, 84],
  [20, 70],
  [54, 34],
  [20, 34],
];

/** The Z, scaled from its 100-unit design box into a `width`-wide mark centred on (0,0). */
export function zPath(width: number): string {
  const scale = width / 100;
  const offset = -50 * scale;
  return `${Z_OUTLINE.map(([x, y], index) => `${index === 0 ? "M" : "L"}${round(x * scale + offset)},${round(y * scale + offset)}`).join(" ")} Z`;
}

/** The design box the Z lives in, as a fraction of its width — used to keep it off the edges. */
export const Z_BOX = { top: -0.5, bottom: 0.5, left: -0.5, right: 0.5 } as const;

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * The eyes, projected on the body as if it were a sphere.
 *
 * Not decoration: on a flat squircle, two circles at a fixed size look pasted on. Shrinking the far
 * eye and nudging both outward is what makes the face turn with the body when it wobbles — the same
 * reason the original build notes call them "ojos sobre una esfera".
 */
export function eyes(rx: number, ry: number): { left: Point; right: Point; size: number } {
  const size = Math.max(2, rx * 0.2);
  return {
    left: { x: -rx * 0.34, y: -ry * 0.06 },
    right: { x: rx * 0.34, y: -ry * 0.06 },
    size,
  };
}
