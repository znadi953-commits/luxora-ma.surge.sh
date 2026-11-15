import { NextResponse } from "next/server";

import { chargeRequest } from "@/billing/charge";
import { requireUser } from "@/auth/guard";
import { buildLesson } from "@/learn/lesson";
import { findLesson, listLessons, saveLesson } from "@/learn/store";

/* POST /api/learn/lesson { goal, topic, level?, sourceTitle?, sourceUrl?, sourceNote?, minutesPerDay? }

   Turns one step of a learning path into a lesson to read — not a link to a repository. A lesson
   the same account already asked for comes back from storage instead of being paid for twice.

   GET /api/learn/lesson — the lessons this account has, newest first. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  let body: {
    goal?: string;
    topic?: string;
    level?: string;
    sourceTitle?: string;
    sourceUrl?: string;
    sourceNote?: string;
    minutesPerDay?: number;
    refresh?: boolean;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const goal = String(body.goal ?? "").trim();
  const topic = String(body.topic ?? "").trim();
  if (topic.length < 2) return NextResponse.json({ error: "Which step should I write the lesson for?" }, { status: 400 });
  if (goal.length < 2) return NextResponse.json({ error: "Write the goal first — a few words is enough." }, { status: 400 });

  const user = await requireUser(request);
  if (user instanceof Response) return user;

  if (!body.refresh) {
    const known = await findLesson(user.id, goal, topic);
    if (known) return NextResponse.json({ ...known, again: true, saved: true });
  }

  const charge = await chargeRequest(request, [{ feature: "enhance" }], `Lesson: ${topic.slice(0, 80)}`);
  if (charge instanceof Response) return charge;

  const built = await buildLesson({
    goal,
    topic,
    level: body.level,
    sourceTitle: body.sourceTitle,
    sourceUrl: body.sourceUrl,
    sourceNote: body.sourceNote,
    minutesPerDay: body.minutesPerDay,
  });

  const stored = await saveLesson({
    userId: user.id,
    goal,
    topic,
    level: ["beginner", "intermediate", "advanced"].includes(body.level ?? "") ? String(body.level) : "beginner",
    sourceTitle: body.sourceTitle,
    sourceUrl: body.sourceUrl,
    lesson: built.lesson,
  });

  return NextResponse.json({
    id: stored?.id ?? "",
    goal,
    topic,
    level: body.level ?? "beginner",
    sourceTitle: body.sourceTitle ?? "",
    sourceUrl: body.sourceUrl ?? "",
    lesson: built.lesson,
    createdAt: stored?.createdAt ?? new Date().toISOString(),
    model: built.model,
    wrote: built.wrote,
    saved: Boolean(stored),
    again: false,
  });
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const lessons = await listLessons(user.id);
  return NextResponse.json({
    lessons: lessons.map((one) => ({
      id: one.id,
      goal: one.goal,
      topic: one.topic,
      title: one.lesson?.title ?? one.topic,
      minutes: one.lesson?.minutes ?? 0,
      createdAt: one.createdAt,
    })),
  });
}
