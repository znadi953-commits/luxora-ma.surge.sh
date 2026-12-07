import { allowAttempt } from "@/auth/users";
import { addVisitorComment, listComments, sanitizeComment, cleanName } from "@/live/show";

/* /api/live/comments — جدار التعليقات المفتوح للعموم (أسلوب Live):
   GET  ?showId=<id>&after=<commentId>  → التعليقات الجديدة
   POST { showId, name?, text }         → إضافة تعليق (بلا روابط، بلا ألفاظ، 280 حرف)
   الحماية: حد أقسى للمراوغات لكل IP و لكل show — ولاريب واحد كل 3 ثوان. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const seen = new Map<string, number[]>();
const BURST_WINDOW_MS = 3_000;
const BURST_MAX = 1;
const PER_SHOW_PER_IP_DAY = 40;

function address(request: Request): string {
  return (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
}

function burstOk(ip: string): boolean {
  const now = Date.now();
  const mine = (seen.get(ip) ?? []).filter((at) => now - at < BURST_WINDOW_MS);
  if (mine.length >= BURST_MAX) return false;
  mine.push(now);
  if (seen.size > 5000) seen.clear();
  seen.set(ip, mine);
  return true;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const showId = Number(url.searchParams.get("showId") ?? 0);
  const after = Number(url.searchParams.get("after") ?? 0);
  if (!Number.isFinite(showId) || showId <= 0) return Response.json({ error: "showId requis" }, { status: 400 });
  const comments = await listComments(showId, Number.isFinite(after) && after > 0 ? after : 0, 40);
  return Response.json({ comments });
}

export async function POST(request: Request) {
  const ip = address(request);
  if (!burstOk(ip)) return Response.json({ error: "بس شوية — تعليق كل 3 ثوان." }, { status: 429 });
  const body = (await request.json().catch(() => ({}))) as { showId?: unknown; name?: unknown; text?: unknown };
  const showId = Number(body.showId ?? 0);
  if (!Number.isFinite(showId) || showId <= 0) return Response.json({ error: "showId requis" }, { status: 400 });
  const cleaned = sanitizeComment(body.text);
  if (!cleaned) return Response.json({ error: "التعليق قصير/كبير بزاف ولا فيه شي حاجة مرفوضة (بلا روابط، بلا ألفاظ — 280 حرف)." }, { status: 400 });
  const day = new Date().toISOString().slice(0, 10);
  try {
    if (!(await allowAttempt(`livecomm:${ip}:${showId}:${day}`, PER_SHOW_PER_IP_DAY, 24 * 60 * 60))) {
      return Response.json({ error: "وصلتي للسقف اليومي ديال التعليقات — ارجع غدا." }, { status: 429 });
    }
  } catch {
    /* a database hiccup must not block a comment */
  }
  const comment = await addVisitorComment(showId, cleanName(body.name), cleaned.text);
  if (!comment) return Response.json({ error: "ما تخزنش — عاود حاول." }, { status: 500 });
  return Response.json({ comment });
}
