import { NextResponse } from "next/server";

import { recordSentinelEvent } from "@/security/sentinel-store";

/* /api/sentinel/report — الباب الداخلي اللي كيستقبل تقارير الـ proxy :
   يسجل الحدث في DB وينبه Telegram (مخفف). محمي بمفتاح داخلي
   (x-sentinel-key = CRON_SECRET) — ماشي API عمومية. */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const key = process.env.CRON_SECRET?.trim();
  if (key && request.headers.get("x-sentinel-key") !== key) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Bad body" }, { status: 400 });

  await recordSentinelEvent({
    ip: String(body.ip ?? ""),
    kind: String(body.kind ?? "probe"),
    severity: String(body.severity ?? "low"),
    score: Number(body.score ?? 0) || 0,
    detail: String(body.detail ?? ""),
    path: String(body.path ?? ""),
    userAgent: String(body.userAgent ?? ""),
    blocked: Boolean(body.blocked),
  });
  return NextResponse.json({ ok: true });
}
