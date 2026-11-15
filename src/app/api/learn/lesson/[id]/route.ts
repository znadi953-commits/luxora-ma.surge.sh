import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { lessonHtml, lessonMarkdown } from "@/learn/lesson";
import { getLesson } from "@/learn/store";

/* GET /api/learn/lesson/<id>            the lesson as JSON
   GET /api/learn/lesson/<id>?format=md   a file the learner keeps (.md)
   GET /api/learn/lesson/<id>?format=html a page that prints as a clean A4 handout (Save as PDF) */

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const { id } = await context.params;
  const found = await getLesson(user.id, id);
  if (!found) return NextResponse.json({ error: "That lesson is not here — write it again and it will be." }, { status: 404 });

  const format = new URL(request.url).searchParams.get("format");
  const meta = { goal: found.goal, sourceTitle: found.sourceTitle, sourceUrl: found.sourceUrl };
  const slug = found.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "lesson";

  if (format === "md") {
    return new Response(lessonMarkdown(found.lesson, meta), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="zin-${slug}.md"`,
        "cache-control": "private, no-store",
      },
    });
  }
  if (format === "html") {
    return new Response(lessonHtml(found.lesson, meta), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
    });
  }
  return NextResponse.json(found);
}
