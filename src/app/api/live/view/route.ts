import { allowAttempt } from "@/auth/users";
import { bumpView } from "@/live/show";

/* /api/live/view — مشاهدة وحدة لكل IP لكل حلقة فالنهار (كنسبة حقيقة «مشاهدات» لا spam). */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
  const body = (await request.json().catch(() => ({}))) as { showId?: unknown };
  const showId = Number(body.showId ?? 0);
  if (!Number.isFinite(showId) || showId <= 0) return Response.json({ error: "showId requis" }, { status: 400 });
  const day = new Date().toISOString().slice(0, 10);
  try {
    if (!(await allowAttempt(`liveview:${ip}:${showId}:${day}`, 3, 24 * 60 * 60))) return Response.json({ ok: true, counted: false });
  } catch {
    /* a database hiccup must not inflate: count anyway is wrong, so skip */
    return Response.json({ ok: true, counted: false });
  }
  await bumpView(showId);
  return Response.json({ ok: true, counted: true });
}
