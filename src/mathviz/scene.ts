/* The math scenes of /math — Manim's idea (a scene is a function of time) without Manim's weight.
 *
 * manimgx (academa-labs) runs Manim CE's Python API on a Rust GPU core, in Pyodide, through WebGPU.
 * That is the right engine for a machine learning shop rendering a lecture series; it is the wrong
 * thing to put inside a page, because it costs a 30 MB interpreter, a WebGPU adapter that most
 * phones do not have, and a first paint of tens of seconds. This studio's rule is that a tool which
 * does not run in front of a visitor is not a tool.
 *
 * So the same idea is here in 300 lines: one scene is `(t) => Prim[]`, plain functions of time, drawn
 * on a canvas at any resolution. Five scenes, each one real mathematics — a Fourier series that
 * traces a square, a tangent that slides on a parabola, a rotating cube, a superellipse that turns a
 * circle into a square, Riemann rectangles that converge.
 *
 * The vocabulary is Manim's on purpose (axes, ticks, `Create`, `Transform`, play time), so a script
 * written against this reads like the Python one.
 */

export type Prim =
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; w?: number; color?: string; dash?: number[]; alpha?: number }
  | { k: "path"; pts: [number, number][]; w?: number; color?: string; fill?: string; closed?: boolean; alpha?: number }
  | { k: "circle"; cx: number; cy: number; r: number; color?: string; fill?: string; w?: number; alpha?: number }
  | { k: "dot"; cx: number; cy: number; r?: number; color?: string; alpha?: number }
  | { k: "text"; x: number; y: number; s: string; size?: number; color?: string; align?: "left" | "center" | "right"; weight?: string; alpha?: number }
  | { k: "rect"; x: number; y: number; w: number; h: number; color?: string; fill?: string; alpha?: number };

/** What a scene receives: the frame size, and the two maps from a small world space to it. */
export type Frame = {
  /** pixels */
  w: number;
  h: number;
  /** world x in [−1, 1] → pixels */
  x: (u: number) => number;
  /** world y in [−1, 1] → pixels (up is positive) */
  y: (v: number) => number;
  /** pixels per world unit, on the shorter side */
  scale: number;
};

export type Scene = {
  id: string;
  name: string;
  /** what a person learns from it, one line */
  line: string;
  /** the Manim construct it imitates */
  like: string;
  seconds: number;
  /** a knob the page can turn, when the scene has one */
  control?: { id: string; label: string; min: number; max: number; step: number; at: number; unit?: string };
  draw: (t: number, frame: Frame, knob: number) => Prim[];
};

export const ACCENT = "#c6f24e";
export const INK = "#f2f4ee";
export const FAINT = "#6f776d";

/** the frame every scene gets: world y is scaled by the aspect, so a circle stays a circle */
export function frameOf(w: number, h: number): Frame {
  const scale = Math.min(w, h) / 2.2;
  return {
    w,
    h,
    scale,
    x: (u) => w / 2 + u * (scale * 0.98),
    y: (v) => h / 2 - v * (scale * 0.98),
  };
}

/** 0 → 1 → 0, so a scene can fade its own furniture in and out */
export function fade(t: number, seconds: number, edge = 0.35): number {
  return Math.min(1, Math.max(0, Math.min(t / edge, (seconds - t) / edge)));
}

function axes(frame: Frame, range = 1, ticks = 4, color = FAINT): Prim[] {
  const out: Prim[] = [];
  out.push({ k: "line", x1: frame.x(-range), y1: frame.y(0), x2: frame.x(range), y2: frame.y(0), color, w: 1.2, alpha: 0.55 });
  out.push({ k: "line", x1: frame.x(0), y1: frame.y(-range), x2: frame.x(0), y2: frame.y(range), color, w: 1.2, alpha: 0.55 });
  for (let i = -ticks; i <= ticks; i++) {
    if (i === 0) continue;
    const u = (i / ticks) * range;
    out.push({ k: "line", x1: frame.x(u), y1: frame.y(0) - 4, x2: frame.x(u), y2: frame.y(0) + 4, color, w: 1, alpha: 0.5 });
    out.push({ k: "line", x1: frame.x(0) - 4, y1: frame.y(u), x2: frame.x(0) + 4, y2: frame.y(u), color, w: 1, alpha: 0.5 });
  }
  return out;
}

/* ── 1 · the Fourier series that draws a square ─────────────────── */

export const fourier: Scene = {
  id: "fourier",
  name: "Série de Fourier",
  line: "Une chaîne de cercles qui tournent: la hauteur de leur pointe, tracée dans le temps, est un signal carré — terme après terme.",
  like: "Fourier pi (manimgx) · Write + Create",
  seconds: 8,
  control: { id: "terms", label: "termes", min: 1, max: 9, step: 1, at: 5 },
  draw: (t, frame, knob) => {
    const terms = Math.max(1, Math.round(knob));
    const omega = 1.05;
    const prims: Prim[] = [];
    const opacity = fade(t, 8);
    const amp = frame.scale * 0.34;
    /* the height of the pen: the sum of the odd harmonics, 4/π · sin(nθ)/n — the square wave's series */
    const heightAt = (at: number) => {
      let sum = 0;
      for (let i = 0; i < terms; i++) {
        const n = 2 * i + 1;
        sum += (Math.sin(n * omega * at) * 4) / (Math.PI * n);
      }
      return sum;
    };

    /* ── the chain, on the left: each circle turns n times faster and is n times smaller ── */
    const originX = frame.x(-0.72);
    const originY = frame.y(0);
    let cx = originX;
    let cy = originY;
    for (let i = 0; i < terms; i++) {
      const n = 2 * i + 1;
      const r = (amp * 4) / (Math.PI * n);
      const angle = n * omega * t;
      prims.push({ k: "circle", cx, cy, r, color: FAINT, w: 1, alpha: 0.3 * opacity });
      prims.push({ k: "line", x1: cx, y1: cy, x2: cx + r * Math.cos(angle), y2: cy - r * Math.sin(angle), color: INK, w: 1.2, alpha: 0.45 * opacity });
      cx += r * Math.cos(angle);
      cy -= r * Math.sin(angle);
    }
    prims.push({ k: "dot", cx, cy, r: 3.6, color: ACCENT, alpha: opacity });

    /* ── the trace, on the right: the pen's HEIGHT against time, so the square wave appears ── */
    const plotX0 = frame.x(-0.12);
    const plotX1 = frame.x(0.98);
    const plotY = frame.y(0);
    prims.push({ k: "line", x1: plotX0, y1: plotY, x2: plotX1, y2: plotY, color: FAINT, w: 1, alpha: 0.35 * opacity, dash: [3, 5] });
    const samples = 260;
    const trail: [number, number][] = [];
    for (let s = 0; s <= samples; s++) {
      const at = (t * s) / samples;
      trail.push([plotX0 + ((plotX1 - plotX0) * s) / samples, plotY - heightAt(at) * amp]);
    }
    prims.push({ k: "path", pts: trail, color: ACCENT, w: 2.2, alpha: opacity });
    const tip = trail.at(-1) ?? [plotX0, plotY];
    prims.push({ k: "dot", cx: tip[0], cy: tip[1], r: 3.4, color: ACCENT, alpha: opacity });
    /* a dashed line from the pen to the trace, so the eye connects the two halves */
    prims.push({ k: "line", x1: cx, y1: cy, x2: tip[0], y2: tip[1], color: ACCENT, w: 1, alpha: 0.22 * opacity, dash: [2, 6] });

    prims.push({
      k: "text",
      x: frame.x(-0.98),
      y: frame.y(0.88),
      s: `f(t) = Σ 4 sin((2k−1)ωt) / (π(2k−1))   ·   ${terms} terme${terms > 1 ? "s" : ""}`,
      size: Math.max(11, frame.scale * 0.072),
      color: INK,
      alpha: 0.85 * opacity,
    });
    return prims;
  },
};

/* ── 2 · the tangent that slides on a parabola ──────────────────── */

export const tangent: Scene = {
  id: "tangent",
  name: "Tangente sur une parabole",
  line: "La dérivée, vue: la pente de la tangente en un point, et sa valeur qui se déplace avec lui.",
  like: "Axes + Create + Transform",
  seconds: 7,
  control: { id: "speed", label: "vitesse", min: 0.3, max: 3, step: 0.1, at: 1 },
  draw: (t, frame, knob) => {
    const opacity = fade(t, 7);
    const prims = axes(frame, 1, 4);
    /* the function the page names, drawn: y = x²/2 − 0,22, so y′ = x — the slope IS the abscissa */
    const f = (u: number) => 0.5 * u * u - 0.22;
    const curve: [number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const u = -1 + (i / 160) * 2;
      curve.push([frame.x(u), frame.y(f(u))]);
    }
    prims.push({ k: "path", pts: curve, color: INK, w: 2.2, alpha: opacity });

    /* the point slides; the line is the tangent, y = f(a) + f′(a)(x − a), not a secant */
    const a = -0.9 + (((t * knob) % 7) / 7) * 1.8;
    const slope = a;
    const tangentAt = (u: number) => f(a) + slope * (u - a);
    prims.push({
      k: "line",
      x1: frame.x(-1),
      y1: frame.y(tangentAt(-1)),
      x2: frame.x(1),
      y2: frame.y(tangentAt(1)),
      color: ACCENT,
      w: 2,
      alpha: 0.85 * opacity,
    });
    prims.push({ k: "dot", cx: frame.x(a), cy: frame.y(f(a)), r: 5, color: ACCENT, alpha: opacity });
    /* the rise over the run, as two short legs — the slope made visible, the way Manim draws it */
    const run = 0.3;
    prims.push({ k: "line", x1: frame.x(a), y1: frame.y(f(a)), x2: frame.x(a + run), y2: frame.y(f(a)), color: FAINT, w: 1, alpha: 0.8 * opacity, dash: [3, 4] });
    prims.push({ k: "line", x1: frame.x(a + run), y1: frame.y(f(a)), x2: frame.x(a + run), y2: frame.y(f(a) + slope * run), color: FAINT, w: 1, alpha: 0.8 * opacity, dash: [3, 4] });
    prims.push({
      k: "text",
      x: frame.x(-0.98),
      y: frame.y(-0.9),
      s: `f(x) = x²/2 − 0,22     x = ${a.toFixed(2)}     f′(x) = x = ${slope.toFixed(2)}`,
      size: Math.max(12, frame.scale * 0.078),
      color: ACCENT,
      alpha: opacity,
    });
    return prims;
  },
};

/* ── 3 · a cube turning in three dimensions ─────────────────────── */

const CUBE: [number, number, number][] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];
const FACES: [number, number, number, number][] = [
  [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4],
];
/** each face's outward normal, so the renderer can tell the near side from the far one */
const NORMALS: [number, number, number][] = [
  [0, 0, -1], [0, 0, 1], [0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0],
];

export const cube: Scene = {
  id: "cube",
  name: "Cube en rotation",
  line: "Une vraie projection 3D: deux rotations, une perspective, et les faces triées par profondeur.",
  like: "ThreeDScene (manimgx est un moteur 3D)",
  seconds: 8,
  control: { id: "speed", label: "vitesse", min: 0.2, max: 2, step: 0.1, at: 1 },
  draw: (t, frame, knob) => {
    const opacity = fade(t, 8);
    const ay = t * 0.55 * knob;
    const ax = 0.42 + Math.sin(t * 0.7 * knob) * 0.35;
    const project = ([x, y, z]: [number, number, number]) => {
      /* rotate around Y then X, then a perspective divide */
      const cy = Math.cos(ay);
      const sy = Math.sin(ay);
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      const cx = Math.cos(ax);
      const sx = Math.sin(ax);
      const y1 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      const d = 4.2;
      const k = d / (d + z2);
      return { u: x1 * k * 0.42, v: y1 * k * 0.42, depth: z2 };
    };
    /* the same rotation, applied to a normal instead of a point: no perspective divide */
    const rotate = ([x, y, z]: [number, number, number]) => {
      const cy = Math.cos(ay);
      const sy = Math.sin(ay);
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      const cx = Math.cos(ax);
      const sx = Math.sin(ax);
      return [x1, y * cx - z1 * sx, y * sx + z1 * cx] as [number, number, number];
    };
    const corners = CUBE.map(project);
    const prims: Prim[] = [];
    const faces = FACES.map((face, index) => {
      const points = face.map((corner) => corners[corner]!);
      const depth = points.reduce((sum, point) => sum + point.depth, 0) / 4;
      const normal = rotate(NORMALS[index]!);
      /* the camera looks down +z: a normal with a negative z points at us */
      const visible = normal[2] < 0;
      /* a single light, high and to the left, diffused on the normal */
      const light = Math.max(0, -0.34 * normal[0] + 0.62 * normal[1] - 0.7 * normal[2]);
      return { points, depth, visible, light };
    }).sort((a, b) => b.depth - a.depth);
    /* far to near: the far faces are filled dark and never stroked, the near ones are shaded by the
       light and carry the lime outline — so the cube reads as a solid, not as a glass crystal */
    for (const face of faces) {
      const shade = Math.round(face.visible ? 12 + face.light * 13 : 7);
      prims.push({
        k: "path",
        pts: face.points.map((point) => [frame.x(point.u), frame.y(point.v)] as [number, number]),
        closed: true,
        fill: `hsl(76 22% ${shade}%)`,
        color: face.visible ? ACCENT : "none",
        w: 1.6,
        alpha: opacity,
      });
    }
    prims.push({ k: "text", x: frame.x(-0.98), y: frame.y(0.9), s: "yaw + pitch · projection perspective", size: Math.max(11, frame.scale * 0.07), color: INK, alpha: 0.8 * opacity });
    return prims;
  },
};

/* ── 4 · superellipse: a circle that becomes a square ───────────── */

export const morph: Scene = {
  id: "morph",
  name: "Cercle → carré",
  line: "La superellipse |x|ⁿ + |y|ⁿ = 1: à n = 2 c'est un cercle, à n = 10 un carré. Une seule formule.",
  like: "Transform (manimgx: set_width / set_height)",
  seconds: 7,
  draw: (t, frame) => {
    const opacity = fade(t, 7);
    const n = 2 + (1 - Math.cos((t / 7) * Math.PI)) * 4.5;
    const prims: Prim[] = [];
    for (let ring = 0; ring < 3; ring++) {
      const scale = 1 - ring * 0.22;
      const pts: [number, number][] = [];
      const steps = 220;
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const x = Math.sign(c) * Math.abs(c) ** (2 / n) * scale;
        const y = Math.sign(s) * Math.abs(s) ** (2 / n) * scale;
        pts.push([frame.x(x), frame.y(y)]);
      }
      prims.push({ k: "path", pts, closed: true, color: ring === 0 ? ACCENT : FAINT, w: ring === 0 ? 2.4 : 1, alpha: (ring === 0 ? 0.95 : 0.4) * opacity });
    }
    prims.push({ k: "text", x: frame.x(0), y: frame.y(-0.86), s: `|x|ⁿ + |y|ⁿ = 1   ·   n = ${n.toFixed(2)}`, size: Math.max(12, frame.scale * 0.085), color: INK, align: "center", alpha: opacity });
    return prims;
  },
};

/* ── 5 · Riemann rectangles that converge ───────────────────────── */

export const riemann: Scene = {
  id: "riemann",
  name: "Sommes de Riemann",
  line: "Des rectangles de plus en plus fins sous une sinusoïde: leur aire totale s'approche de l'intégrale, et le chiffre se stabilise.",
  like: "Create + rate func / play",
  seconds: 7,
  control: { id: "steps", label: "vers n", min: 4, max: 60, step: 1, at: 40 },
  draw: (t, frame, knob) => {
    const opacity = fade(t, 7);
    const g = (u: number) => Math.sin(u * 2.4) * 0.4 + 0.48;
    const target = Math.max(2, Math.round(knob));
    const n = Math.max(2, Math.round(2 + (target - 2) * Math.min(1, t / 5.5)));
    const prims = axes(frame, 1, 4);
    /* the rectangles, drawn from the curve's own sample at each left edge */
    let area = 0;
    for (let i = 0; i < n; i++) {
      const u0 = -0.95 + (i / n) * 1.9;
      const u1 = -0.95 + ((i + 1) / n) * 1.9;
      const height = g(u0);
      area += height * (u1 - u0);
      prims.push({
        k: "rect",
        x: frame.x(u0),
        y: frame.y(height),
        w: frame.x(u1) - frame.x(u0),
        h: frame.y(0) - frame.y(height),
        fill: ACCENT,
        color: ACCENT,
        alpha: 0.14 * opacity,
      });
    }
    const curve: [number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const u = -0.95 + (i / 160) * 1.9;
      curve.push([frame.x(u), frame.y(g(u))]);
    }
    prims.push({ k: "path", pts: curve, color: INK, w: 2.2, alpha: opacity });
    prims.push({
      k: "text",
      x: frame.x(-0.98),
      y: frame.y(0.9),
      s: `n = ${n} → ${target}    Σ f(xᵢ)Δx = ${area.toFixed(3)}`,
      size: Math.max(12, frame.scale * 0.08),
      color: ACCENT,
      alpha: opacity,
    });
    return prims;
  },
};

export const SCENES: Scene[] = [fourier, tangent, cube, morph, riemann];

export function sceneById(id: string): Scene {
  return SCENES.find((scene) => scene.id === id) ?? SCENES[0]!;
}
