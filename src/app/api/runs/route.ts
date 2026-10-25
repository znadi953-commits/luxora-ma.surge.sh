import { NextResponse } from "next/server";

import { listRuns, runCount } from "@/agent/runs";
import { requireUser } from "@/auth/guard";

/* GET /api/runs?limit=30 — this account's agent checkpoints, newest first. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 30);
  const [runs, total] = await Promise.all([listRuns(user.id, Number.isFinite(limit) ? limit : 30), runCount(user.id)]);
  return NextResponse.json({ runs, total });
}
