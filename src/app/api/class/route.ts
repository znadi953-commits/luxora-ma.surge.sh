import { chargeRequest } from "@/billing/charge";
import { buildLesson } from "@/class/lesson";
import { currentDeviceId, recordAsset } from "@/gallery";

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
      theme: typeof body.theme === "string" ? body.theme : undefined,
      signal: request.signal,
    });
    if (!lesson.ok) {
      await charge.refund("no lesson");
      return Response.json({ error: lesson.error }, { status: 502 });
    }
    /* the deck is a deliverable with no file behind it: the library keeps its text */
    /* awaited, not fired and forgotten: when a serverless response returns the instance can freeze
       before an un-awaited insert lands, and the library stays empty for a deck that was really
       made. The T91 audit found this by asking for a class and then looking for it in the year. */
    await recordAsset({
      deviceId: await currentDeviceId(),
      kind: "deck",
      title: lesson.title,
      meta: {
        text: [`${lesson.title} · ${lesson.level} · ${lesson.slides.length} slides`, ...lesson.slides.map((slide, index) => `${index + 1}. ${slide.title} — ${slide.bullets.slice(0, 3).join("; ")}`), "", ...lesson.quiz.map((item, index) => `Q${index + 1}. ${item.question}`)].join("\n"),
        slides: lesson.slides.length,
        quiz: lesson.quiz.length,
        topic: lesson.topic,
      },
    });
    return Response.json(lesson, { headers: charge.headers });
  } catch (error) {
    await charge.refund("error");
    return Response.json({ error: error instanceof Error ? error.message : "The class failed." }, { status: 502 });
  }
}
