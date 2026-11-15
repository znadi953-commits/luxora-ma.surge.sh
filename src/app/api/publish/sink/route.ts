import { NextResponse } from "next/server";

import { signBody } from "@/publish/store";

/* Zin's own sink — the end of the test pipe.
 *
 * It exists so the queue can be proved end to end without asking the user for a token to somebody
 * else's service: the test button queues a post at this address, the same delivery code runs, and
 * what arrives here is what a Telegram channel would have received.
 *
 * It is public (a server calling it has no session), so it does not trust the caller: it accepts a
 * body only when the signature matches the site's own secret, and it stores nothing. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-zin-sink") ?? "";
  if (!signature || signature !== signBody(raw)) {
    return NextResponse.json({ error: "Not signed by Zin." }, { status: 401 });
  }
  let parsed: { text?: string } = {};
  try {
    parsed = JSON.parse(raw) as { text?: string };
  } catch {
    /* the body is remembered as raw text below */
  }
  /* echo back what arrived: the test button shows this line, so the person sees their own words
     coming out of the other end instead of a green tick that proves nothing */
  return NextResponse.json({
    ok: true,
    received: (parsed.text ?? raw).slice(0, 300),
    bytes: raw.length,
    at: new Date().toISOString(),
  });
}

export async function GET() {
  return NextResponse.json({ ok: true, what: "Zin's delivery sink: POST a signed body. Used by the queue's test button." });
}
