import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { remixPlan } from "@/remix/plan";

/* POST /api/remix { url: "https://youtube.com/watch?v=…", subject?: "my topic" }

   A video that worked, taken apart: its beats with real timings, ten new hooks,
   titles, and a shot list a stock search can fill. The structure is analysis;
   the new video is the user's own. */

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { url?: string; subject?: string } = {};
  try {
    body = (await request.json()) as { url?: string; subject?: string };
  } catch {
    return NextResponse.json({ error: "Send JSON: {\"url\": \"https://youtube.com/watch?v=…\"}." }, { status: 400 });
  }
  const url = (body.url ?? "").trim();
  if (!url) return NextResponse.json({ error: "Paste a YouTube link." }, { status: 400 });

  const plan = await remixPlan(url, (body.subject ?? "").trim().slice(0, 200));
  if ("error" in plan) return NextResponse.json({ error: plan.error }, { status: 422 });
  return NextResponse.json(plan);
}
