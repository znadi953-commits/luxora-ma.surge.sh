import { chargeRequest } from "@/billing/charge";
import { buildLesson } from "@/class/lesson";

/* /api/class — a topic becomes a lesson: slides with a teacher narrating them, AI classmates and
   their questions, a quiz, and one offline HTML deck. Two model calls, so it is charged as one
   chat message; a failed lesson is refunded. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 600) : "";
  if (topic.length < 4) return Response.json({ error: "Say what the class is about." }, { status: 400 });
  const charge = await chargeRequest(request, [{ feature: "chat" }], "Class");
  if (charge instanceof Response) return charge;
  try {
    const lesson = await buildLesson({
      topic,
      level: typeof body.level === "string" ? body.level : undefined,
      minutes: Number(body.minutes),
      language: typeof body.language === "string" ? body.language : undefined,
      signal: request.signal,
    });
    if (!lesson.ok) {
      await charge.refund("no lesson");
      return Response.json({ error: lesson.error }, { status: 502 });
    }
    return Response.json(lesson, { headers: charge.headers });
  } catch (error) {
    await charge.refund("error");
    return Response.json({ error: error instanceof Error ? error.message : "The class failed." }, { status: 502 });
  }
}
