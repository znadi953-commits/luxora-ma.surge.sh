import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { buildPath, pathText, type Level } from "@/learn/plan";

/* POST /api/learn { goal, level?, minutesPerDay? }

   Turns a goal into a staged path built from five free curricula — roadmap.sh,
   the awesome index, build-your-own-x, the System Design Primer and the OpenAI
   Cookbook — read keyless from their repositories. Every step is a real link;
   nothing is invented and nothing is stored. Free: it costs no tokens. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { goal?: string; level?: Level; minutesPerDay?: number } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON: {\"goal\": \"backend developer\"}." }, { status: 400 });
  }
  const goal = (body.goal ?? "").trim();
  if (goal.length < 3) return NextResponse.json({ error: "Write what you want to get good at — a few words is enough." }, { status: 400 });

  try {
    const path = await buildPath({ goal, level: body.level, minutesPerDay: Number(body.minutesPerDay) || 60 });
    return NextResponse.json({ path, text: pathText(path) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The path could not be built." }, { status: 422 });
  }
}
