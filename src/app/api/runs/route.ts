import { NextResponse } from "next/server";

import { listRuns, runCount, setVerdict, verdictStats } from "@/agent/runs";
import { requireUser } from "@/auth/guard";
import { remember } from "@/mind/store";

/* GET /api/runs?limit=30 — this account's agent checkpoints, newest first, with the
   measurement the oversight layer needs (how often a person overturned a run).
   POST /api/runs — the human override: {id, verdict: "good" | "wrong", note?}. A "wrong"
   with a reason is written into the agent's memory, so the next run reads it. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 30);
  const [runs, total, stats] = await Promise.all([
    listRuns(user.id, Number.isFinite(limit) ? limit : 30),
    runCount(user.id),
    verdictStats(user.id),
  ]);
  return NextResponse.json({ runs, total, stats });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  let body: { id?: unknown; verdict?: unknown; note?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON: {id, verdict, note}." }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id.trim().slice(0, 60) : "";
  const verdict = body.verdict === "wrong" ? "wrong" : body.verdict === "good" ? "good" : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 600) : "";
  if (!id || !verdict) return NextResponse.json({ error: "Give the run id and verdict good|wrong." }, { status: 400 });

  const run = await setVerdict(user.id, id, verdict, note);
  if (!run) return NextResponse.json({ error: "No run with that id on this account." }, { status: 404 });

  let learned = 0;
  if (verdict === "wrong") {
    /* the reason is the lesson: it is read back by every later run, so the mistake is not repeated */
    const lesson =
      `The user looked at this run and said it was wrong.\n\nThey asked: ${run.prompt.slice(0, 400)}\n` +
      `The agent answered: ${run.answer.slice(0, 600)}\n` +
      `The tools it used: ${run.steps.map((step) => step.tool).join(", ") || "none"}\n` +
      `What the user said instead: ${note || "(no reason given — ask what was wrong before repeating that answer)"}`;
    const saved = await remember({
      userId: user.id,
      deviceId: user.device_id ?? undefined,
      title: `Correction on a run: ${run.prompt.slice(0, 90) || run.id}`,
      body: lesson,
      source: "run-override",
      tags: ["correction", "oversight", ...run.steps.map((step) => step.tool).slice(0, 4)],
    }).catch(() => ({ saved: [], skipped: 1 }));
    learned = saved.saved.length;
  }

  const stats = await verdictStats(user.id);
  return NextResponse.json({ run, learned, stats });
}
