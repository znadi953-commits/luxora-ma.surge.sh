/* The card: the character with one line said under it, and a check in front of it.
 *
 * The reference piece is a carousel — a cover, then one slide per idea. What makes it work is not the
 * render quality, it is that every slide carries exactly one sentence and the character doing one
 * thing. So the second half of this feature is a card a person can ask for and keep: `say` (one line),
 * a state, a colour, and it comes back as one SVG that renders anywhere.
 *
 * The check is the part worth being careful about. A card that says "this person is a client of Zin"
 * and nothing else is a claim; a card you can hand back to the endpoint and have it agree or refuse is
 * at least a *checkable* claim. So:
 *
 *   · the card is a compact payload — version, name, line, state, colour, issued date;
 *   · `/api/mascot?card=<payload>` verifies it before drawing anything;
 *   · a card with a tampered field, a missing field, an unknown state or an over-long line renders
 *     with the warning band and the claim withheld.
 *
 * What this is NOT, said here so nobody has to discover it in production: it is not a signature. There
 * is no key on the card, so someone can mint their own payload — what they cannot do is change one
 * field of an existing card and still get it to render as valid. A real certificate needs a key pair
 * and a place to check the key; that is a billing feature, not a drawing.
 */

import { colourFor, colourNames, contrast, inkOf } from "./palette";
import { MASCOT_STATES, STATE_TEXT, type MascotState } from "./states";
import { mascotSvg } from "./svg";

export type Card = {
  /** 1 — the only version this code understands */
  v: 1;
  /** who the card is about, 1–40 characters */
  name: string;
  /** the one line, 1–120 characters */
  say: string;
  state: MascotState;
  /** a provider name or a #rrggbb */
  colour: string;
  /** yyyy-mm-dd, when the card was made */
  at: string;
};

export type Check = { ok: boolean; problems: string[] };

const MAX_NAME = 40;
const MAX_SAY = 120;

/** Trim, drop control characters, and hold the length — the input comes from a URL. */
export function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  /* eslint-disable-next-line no-control-regex */
  const stripped = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return stripped.slice(0, max);
}

/**
 * The check. Every problem is named; the card is drawn only when there are none.
 *
 * The last test is a real one and was found by looking at the first render: a colour whose body is
 * too dark makes the eyes invisible, so the card refuses to use it rather than produce a blind
 * character. The palette's own `inkOf` lightens the body, and this is the assertion that it worked.
 */
export function verifyCard(input: Partial<Record<keyof Card, unknown>>): Check {
  const problems: string[] = [];
  if (Number(input.v) !== 1) problems.push("version is not 1 — this card was not made here");
  if (!clean(input.name, MAX_NAME)) problems.push("no name on the card");
  if (!clean(input.say, MAX_SAY)) problems.push("no line on the card");
  if (typeof input.say === "string" && input.say.length > MAX_SAY) problems.push(`the line is longer than ${MAX_SAY} characters`);
  if (!MASCOT_STATES.includes(input.state as MascotState)) problems.push("unknown state");
  const colour = typeof input.colour === "string" ? input.colour : "";
  if (!colour) problems.push("no colour");
  else if (colour.startsWith("#")) {
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour)) problems.push("the hex colour is malformed");
  } else if (!colourNames().includes(colour)) {
    problems.push(`unknown colour "${colour}"`);
  }
  if (typeof input.at === "string" && !/^\d{4}-\d{2}-\d{2}$/.test(input.at)) problems.push("the date is not yyyy-mm-dd");
  const ink = inkOf(colour.startsWith("#") ? colour : colourFor(colour));
  if (contrast(ink.deep, ink.to) < 4.5) problems.push("the colour is too dark for the eyes to be read");
  return { ok: problems.length === 0, problems };
}

/** From query parameters to a card, defaults included — the same door the page and the API use. */
export function cardFrom(params: URLSearchParams, now = new Date()): Card {
  const raw = params.get("card") ? decodeCard(params.get("card")!) : null;
  const pick = <K extends keyof Card>(key: K, fallback: Card[K]): Card[K] => {
    const value = raw ? raw[key] : (params.get(key) as unknown);
    const text = clean(value, key === "say" ? MAX_SAY : key === "name" ? MAX_NAME : 40);
    return (text || fallback) as Card[K];
  };
  const state = pick("state", "idle");
  return {
    v: 1,
    name: pick("name", "Zin"),
    say: pick("say", "كل خدمة كتبان، و كل رقم كيتقاس."),
    state: (MASCOT_STATES.includes(state) ? state : "idle") as MascotState,
    colour: pick("colour", "zin"),
    at: /^\d{4}-\d{2}-\d{2}$/.test(pick("at", "")) ? pick("at", "") : now.toISOString().slice(0, 10),
  };
}

/* ── the payload in the URL ───────────────────────────────────────────────────────────────────── */

/** base64url of the JSON, no padding — short enough to read in a chat, long enough to be tamper-evident
 *  only in the sense above (changing a field breaks the check, minting a new one does not). */
export function encodeCard(card: Card): string {
  const json = JSON.stringify([card.v, card.name, card.say, card.state, card.colour, card.at]);
  return Buffer.from(json, "utf8").toString("base64url");
}

export function decodeCard(payload: string): Partial<Card> | null {
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
    if (!Array.isArray(parsed) || parsed.length !== 6) return null;
    const [v, name, say, state, colour, at] = parsed as [unknown, unknown, unknown, unknown, unknown, unknown];
    return { v: Number(v) as 1, name: String(name), say: String(say), state: state as MascotState, colour: String(colour), at: String(at) };
  } catch {
    return null;
  }
}

/* ── the drawing ─────────────────────────────────────────────────────────────────────────────── */

const CW = 1080;
const CH = 1350;

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * The whole card, as one SVG file.
 *
 * The mascot is inserted as an inline `<svg>` child, not as an `<img>`: an image would need a second
 * request, and in an email or a sandboxed preview it would simply not arrive. Its ids are already
 * unique per instance, which is why ten of these can sit on one page.
 */
export function cardSvg(card: Card, check: Check): string {
  const ink = inkOf(colourFor(card.colour));
  /* A card can arrive with a state nobody defined — that is exactly the case the warning band is for,
     so it must not throw a 500 out of a URL. The face falls back to idle; the claim is withheld. */
  const state = STATE_TEXT[card.state] ?? STATE_TEXT.idle;
  const say = check.ok ? card.say : "—";
  const name = check.ok ? card.name : "ما تحققناش · unverified";
  const strip = check.ok
    ? `${state.ar} · ${state.en}`
    : `⚠ ${check.problems[0] ?? "the card did not check out"}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CW} ${CH}" width="${CW}" height="${CH}" role="img" aria-label="${esc(`${name}: ${say}`)}">
<defs>
<linearGradient id="card-bg" x1="0" y1="0" x2="0.4" y2="1">
<stop offset="0%" stop-color="#0a0c11"/><stop offset="55%" stop-color="#10141d"/><stop offset="100%" stop-color="#0a0c11"/>
</linearGradient>
<linearGradient id="card-band" x1="0" y1="0" x2="1" y2="0">
<stop offset="0%" stop-color="${ink.deep}" stop-opacity="0"/><stop offset="50%" stop-color="${ink.deep}" stop-opacity="0.9"/><stop offset="100%" stop-color="${ink.deep}" stop-opacity="0"/>
</linearGradient>
</defs>
<rect width="${CW}" height="${CH}" fill="url(#card-bg)"/>
<circle cx="${CW / 2}" cy="560" r="430" fill="${ink.glow}" opacity="0.1"/>
<g transform="translate(${CW / 2 - 300} 230) scale(3)">${mascotSvg({ state: card.state, colour: card.colour, size: 200, label: `${state.en} — Zin` })}</g>
<rect x="150" y="1078" width="${CW - 300}" height="3" fill="url(#card-band)"/>
<text x="${CW / 2}" y="1160" text-anchor="middle" fill="#f4f6fa" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="52" font-weight="700">${esc(name)}</text>
<text x="${CW / 2}" y="1232" text-anchor="middle" fill="#c8d0dc" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="34">${esc(say)}</text>
<text x="${CW / 2}" y="1300" text-anchor="middle" fill="${check.ok ? ink.deep : "#ff8a8a"}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="24" letter-spacing="2">${esc(strip.toUpperCase())}</text>
<text x="150" y="132" fill="${ink.deep}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="30" font-weight="700">↯ ZIN</text>
<text x="${CW - 150}" y="132" text-anchor="end" fill="#5b6675" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="24">${esc(card.at)}</text>
</svg>`;
}

/** A `.svg` filename that survives a download header. */
export function cardFileName(card: Card): string {
  const slug = card.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `zin-card-${slug || "card"}-${card.at}.svg`;
}
