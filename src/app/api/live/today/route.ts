import { currentShow, LIVE_AGENTS, listComments } from "@/live/show";
import { one, t } from "@/db";

/* /api/live/today — الحلقة الحالية + آخر التعليقات (قراءة عامة، خفيفة).
   العدّاد الحقيقي ديال المشاهدة كيزيد غير من /api/live/view (مرة واحدة فالسيسيون). */

export const dynamic = "force-dynamic";
/* إلا طاح توليد الحلقة+الصوت on-demand (كل 6 ساعات) — الموديل + 4-8 مقاطع MP3 ~كياخذو وقت */
export const maxDuration = 120;

export async function GET() {
  try {
    const show = await currentShow();
    const comments = await listComments(show.id, 0, 40);
    const statsRow = await one<{ n: string; off: string }>(
      `select count(*)::text as n, count(*) filter (where disabled)::text as off from ${t("published_sites")}`,
    ).catch(() => null);
    return Response.json({
      show: {
        id: show.id,
        topic: show.topic,
        durationSec: show.durationSec,
        likes: show.likes,
        views: show.views,
        createdAt: show.createdAt,
        segments: show.segments,
      },
      stats: { publishedSites: Number(statsRow?.n ?? 0), disabledSites: Number(statsRow?.off ?? 0) },
      agents: LIVE_AGENTS,
      serverTime: Date.now(),
      comments,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
