import { unauthorized, userFromRequest } from "@/auth/current";
import { lessonToPptx } from "@/class/pptx";
import type { Lesson } from "@/class/lesson";

/* /api/class/pptx — the class as a real PowerPoint file. Built here from the lesson JSON the page
   already has (no model, no cost): one slide per scene, narration kept as the speaker line. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => null)) as Lesson | null;
  if (!body || !Array.isArray(body.slides) || body.slides.length === 0) {
    return Response.json({ error: "Send the lesson you want exported." }, { status: 400 });
  }
  const lesson: Lesson = {
    ...body,
    quiz: Array.isArray(body.quiz) ? body.quiz : [],
    homework: Array.isArray(body.homework) ? body.homework : [],
    slides: body.slides.slice(0, 20),
  };
  const bytes = lessonToPptx(lesson);
  const name = (lesson.title || "zin-class").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "zin-class";
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="${name}.pptx"`,
      "Cache-Control": "no-store",
    },
  });
}
