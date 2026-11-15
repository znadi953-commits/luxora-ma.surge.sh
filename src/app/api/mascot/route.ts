import { NextResponse } from "next/server";

import { cardFileName, cardFrom, cardSvg, encodeCard, verifyCard } from "@/mascot/scene";
import { MASCOT_STATES } from "@/mascot/states";
import { colourNames } from "@/mascot/palette";
import { mascotDataUri, mascotSvg } from "@/mascot/svg";

/* The character, as a file.
 *
 *   GET /api/mascot?state=work&colour=gemini&size=200      → one SVG
 *   GET /api/mascot?format=png-less…                        → (no rasteriser here: see below)
 *   GET /api/mascot?format=data                             → a data URI, for CSS or an <img>
 *   GET /api/mascot?card=1&say=…&name=…&state=…&colour=…    → the card, as an SVG
 *   GET /api/mascot?card=<payload>                          → the card, checked before it is drawn
 *   POST /api/mascot  {...card}                             → the check alone, as JSON
 *
 * No account and no charge on purpose: a mascot is a link somebody pastes in a deck, and asking them
 * to sign in first is how a nice thing stays unused. Nothing is stored either — the drawing is
 * computed from the query string, so there is no state to leak and no cleanup to forget.
 *
 * There is no PNG endpoint, and that is a decision rather than an omission: rasterising needs a
 * headless browser or a native library, both of which would be the heaviest thing on this deployment.
 * Every tool that wants a picture accepts an SVG (Figma, Figma Slides, Keynote, Word, PowerPoint,
 * Illustrator). The page says so instead of offering a button that fails.
 */

export const dynamic = "force-dynamic";

const ONE_YEAR = "public, max-age=31536000, immutable";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  if (params.get("card")) {
    const card = cardFrom(params);
    const check = verifyCard(card);
    const svg = cardSvg(card, check);
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "content-disposition": `inline; filename="${cardFileName(card)}"`,
        "cache-control": "no-store",
        "x-card-ok": String(check.ok),
      },
    });
  }

  const state = params.get("state") ?? "idle";
  if (!MASCOT_STATES.includes(state as (typeof MASCOT_STATES)[number])) {
    return NextResponse.json(
      { error: `Unknown state "${state}".`, states: MASCOT_STATES, colours: colourNames() },
      { status: 400 },
    );
  }
  const size = Math.max(16, Math.min(1024, Number(params.get("size")) || 200));
  const colour = params.get("colour") ?? "zin";
  const options = { state: state as (typeof MASCOT_STATES)[number], colour, size };

  if (params.get("format") === "data") {
    return NextResponse.json({ uri: mascotDataUri(options), state, colour, size });
  }

  return new Response(mascotSvg(options), {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": ONE_YEAR },
  });
}

/** The check, so a page can ask "is this card real?" without drawing it. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Send a card as JSON." }, { status: 400 });
  const card = cardFrom(new URLSearchParams(Object.entries(body).map(([key, value]) => [key, String(value)])));
  const check = verifyCard(card);
  return NextResponse.json({ ok: check.ok, problems: check.problems, card, payload: encodeCard(card) });
}
