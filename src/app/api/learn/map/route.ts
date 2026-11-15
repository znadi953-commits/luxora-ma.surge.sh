import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { chargeRequest } from "@/billing/charge";
import { buildMap } from "@/learn/map";
import { drawioLink } from "@/learn/drawio";
import { findMap, saveMap } from "@/learn/store";

/* POST /api/learn/map { goal, topic, level?, sectionHeadings? }
 *
 * The diagram for one step, drawn by Zin so the learner does not have to leave the site to see the
 * shape of a subject. Cached: the same step asked twice is free. */

export const dynamic = "force-dynamic";
export const maxDuration = 90;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: {
    goal?: string;
    topic?: string;
    level?: string;
    sectionHeadings?: string[];
    stage?: string;
    before?: string[];
    after?: string[];
    note?: string;
    refresh?: boolean;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const goal = String(body.goal ?? "").trim();
  const topic = String(body.topic ?? "").trim();
  if (topic.length < 2 || goal.length < 2) return NextResponse.json({ error: "Which step should I draw?" }, { status: 400 });

  if (!body.refresh) {
    const known = await findMap(user.id, goal, topic);
    if (known) return NextResponse.json({ ...known, again: true });
  }

  const charge = await chargeRequest(request, [{ feature: "enhance" }], `Map: ${topic.slice(0, 80)}`);
  if (charge instanceof Response) return charge;

  const built = await buildMap({
    goal,
    topic,
    level: body.level,
    sectionHeadings: Array.isArray(body.sectionHeadings) ? body.sectionHeadings.slice(0, 12) : undefined,
    stage: typeof body.stage === "string" ? body.stage.slice(0, 120) : "",
    before: Array.isArray(body.before) ? body.before.slice(0, 6).map((item) => String(item).slice(0, 90)) : [],
    after: Array.isArray(body.after) ? body.after.slice(0, 6).map((item) => String(item).slice(0, 90)) : [],
    note: typeof body.note === "string" ? body.note.slice(0, 200) : "",
  });
  const stored = await saveMap({ userId: user.id, goal, topic, map: built.map });
  return NextResponse.json({
    id: stored?.id ?? "",
    goal,
    topic,
    map: built.map,
    drawn: built.drawn,
    again: false,
    model: built.model,
    saved: Boolean(stored),
    /* the same map as a draw.io document — a link you can open and move the boxes in (src/learn/drawio.ts) */
    drawio: drawioLink(built.map),
  });
}
