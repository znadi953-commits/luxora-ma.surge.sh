/* One character per model, each in its own colour, all of them ours.
 *
 * The reference piece shows the mascot wearing a wizard hat while a panel behind it lists Claude Code,
 * Cursor, Codex, GitHub, n8n, Gemini CLI, Ollama, LM Studio, Stripe, Apple Music. That list is the
 * idea worth taking: the character is a *badge* for whatever is doing the work, so a screenshot tells
 * you at a glance which tool ran.
 *
 * We have a real list to badge — `src/router/providers.ts` — and the run already reports which one
 * answered (`{type:"model", provider, model}`). So every provider gets a colour, and the Z on the
 * chest takes that colour, deepened. No framework logos are copied: a client sees "the blue one
 * answered", and the caption says which.
 *
 * The colours are chosen to survive being seen at 28px on a dark background and at 400px in the
 * gallery, which is why they are saturated and differ in hue by at least ~30°.
 */

export type Ink = {
  /** the deep colour: the Z, the orbit ring, the accent marks */
  deep: string;
  /** the body, top to bottom */
  from: string;
  to: string;
  /** the soft glow behind the body */
  glow: string;
};

/** Everything we can badge today: the router's providers, plus the tools the reference lists. */
export const MASCOT_COLOURS: Record<string, string> = {
  /* ── the router's own providers (src/router/providers.ts) ── */
  gemini: "#4c8dff",
  groq: "#f55036",
  cerebras: "#f7a11a",
  openrouter: "#8b5cf6",
  mistral: "#ff7000",
  sambanova: "#6e4ff6",
  nvidia: "#76b900",
  ovh: "#2f6fb5",
  llm7: "#14b8a6",
  pollinations: "#e255a1",
  ollama: "#8b93a7",
  openai: "#10a37f",
  anthropic: "#d97757",
  custom: "#64748b",
  aihorde: "#b91c1c",
  /* ── the tools on the reference panel, and ours ── */
  github: "#a9b3c4",
  stripe: "#635bff",
  n8n: "#ea4b71",
  lmstudio: "#22d3ee",
  zin: "#a3e635",
};

/** The colour used when a name is not in the table — ours, never a random hue. */
export const DEFAULT_COLOUR = MASCOT_COLOURS.zin!;

export function colourFor(name: string | undefined): string {
  if (!name) return DEFAULT_COLOUR;
  const key = name.trim().toLowerCase();
  return MASCOT_COLOURS[key] ?? DEFAULT_COLOUR;
}

/** Every name we can badge, in a stable order for the gallery. */
export function colourNames(): string[] {
  return Object.keys(MASCOT_COLOURS);
}

/* ── colour arithmetic, so the shades are computed instead of hand-picked 20 times ───────────── */

function toRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;
}

/** `amount` of white mixed into a colour: 0 keeps it, 1 makes it white. */
export function lighten(hex: string, amount: number): string {
  const [r, g, b] = toRgb(hex);
  return toHex([r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount]);
}

/** `amount` of black mixed in. */
export function darken(hex: string, amount: number): string {
  const [r, g, b] = toRgb(hex);
  return toHex([r * (1 - amount), g * (1 - amount), b * (1 - amount)]);
}

/** Relative luminance, WCAG's formula. */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The four shades the drawing needs, from one hue.
 *
 * The body stays light (a tint) so the character reads as soft rather than as a coloured blob, and the
 * ink is the hue deepened until it clears 4.5:1 against that body — a Z you cannot read at 28px is a
 * smudge with ambitions.
 */
export function inkOf(hex: string): Ink {
  const from = lighten(hex, 0.82);
  const to = lighten(hex, 0.5);
  let deep = darken(hex, 0.28);
  let guard = 0;
  while (contrast(deep, to) < 4.5 && guard < 12) {
    deep = darken(deep, 0.12);
    guard += 1;
  }
  return { deep, from, to, glow: lighten(hex, 0.25) };
}
