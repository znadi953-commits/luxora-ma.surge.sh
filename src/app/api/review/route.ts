import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { approve, describe, listReviews, propose, reject, type Kind } from "@/review/store";

/* /api/review — the queue between "the agent wants to" and "it happened".

   GET  ?status=pending|approved|rejected|failed|all
   POST { action: "propose" | "approve" | "reject" | "drop", ... } */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const status = new URL(request.url).searchParams.get("status") ?? "pending";
  const reviews = await listReviews(user.id, status);
  return NextResponse.json({
    reviews: reviews.map((review) => ({ ...review, preview: describe(review.kind as Kind, review.detail) })),
  });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { action?: string; kind?: string; title?: string; detail?: Record<string, unknown>; id?: string; note?: string; html?: string; name?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }

  if (body.action === "approve") {
    if (!body.id) return NextResponse.json({ error: "Which proposal?" }, { status: 400 });
    const done = await approve(user.id, body.id);
    return NextResponse.json(done, { status: done.ok ? 200 : 400 });
  }
  if (body.action === "reject") {
    if (!body.id) return NextResponse.json({ error: "Which proposal?" }, { status: 400 });
    return NextResponse.json({ rejected: await reject(user.id, body.id, body.note ?? "") });
  }

  /* publish straight into the queue: the chat's Publish button uses this when the account asked
     to see things before they go live */
  const kind = (body.kind ?? (body.html ? "site_publish" : "")) as Kind;
  const detail = body.detail ?? (body.html ? { html: body.html, title: body.name ?? "" } : {});
  const made = await propose({ userId: user.id, kind, title: body.title ?? body.name ?? "", detail });
  if ("error" in made) return NextResponse.json({ error: made.error }, { status: 400 });
  return NextResponse.json(made);
}
