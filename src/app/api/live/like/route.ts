import { likeShow } from "@/live/show";

/* /api/live/like — قلب واحد لكل ضغطة (حد 30 فدقيقة لكل IP). */

export const dynamic = "force-dynamic";

const seen = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
  const now = Date.now();
  const mine = (seen.get(ip) ?? []).filter((at) => now - at < WINDOW_MS);
  if (mine.length >= MAX_PER_WINDOW) return Response.json({ error: "شوية على الفرح 😄" }, { status: 429 });
  mine.push(now);
  if (seen.size > 5000) seen.clear();
  seen.set(ip, mine);

  const body = (await request.json().catch(() => ({}))) as { showId?: unknown };
  const showId = Number(body.showId ?? 0);
  if (!Number.isFinite(showId) || showId <= 0) return Response.json({ error: "showId requis" }, { status: 400 });
  const likes = await likeShow(showId);
  if (likes === null) return Response.json({ error: "l' show ماشي موجود" }, { status: 404 });
  return Response.json({ likes });
}
