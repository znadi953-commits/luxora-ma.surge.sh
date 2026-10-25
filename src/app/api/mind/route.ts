import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { currentDeviceId } from "@/gallery";
import { briefing, forget, recall, remember, stats } from "@/mind/store";

/* POST /api/mind { action: "learn" | "recall" | "forget" | "list", … }

   The account's own material, the thing that makes the agent *theirs*: a formation
   pasted in the chat, the rules of their shop, the words their customers use. Free,
   per account, and never shared between accounts. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const [summary, hits] = await Promise.all([stats(user.id), recall(user.id, new URL(request.url).searchParams.get("q") ?? "", 8)]);
  return NextResponse.json({ ...summary, notes: hits });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { action?: string; title?: string; text?: string; tags?: string[]; id?: string; q?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }

  const action = body.action ?? "learn";
  try {
    if (action === "learn") {
      const text = (body.text ?? "").trim();
      if (text.length < 8) return NextResponse.json({ error: "Paste what the agent should learn (a few lines at least)." }, { status: 400 });
      const deviceId = await currentDeviceId().catch(() => null);
      const result = await remember({ userId: user.id, deviceId, title: body.title ?? "", body: text, source: "chat", tags: body.tags });
      const summary = await stats(user.id);
      return NextResponse.json({
        saved: result.saved.map((note) => ({ id: note.id, title: note.title, chars: note.body.length })),
        skipped: result.skipped,
        count: summary.count,
      });
    }
    if (action === "recall") {
      const hits = await recall(user.id, body.q ?? "", 8);
      return NextResponse.json({ notes: hits, briefing: await briefing(user.id, body.q ?? "", 5) });
    }
    if (action === "forget") {
      return NextResponse.json({ removed: await forget(user.id, body.id) });
    }
    if (action === "list") {
      return NextResponse.json(await stats(user.id));
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The mind could not be reached." }, { status: 500 });
  }
}
