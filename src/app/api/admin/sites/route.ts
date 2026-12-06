import { requireAdmin } from "@/auth/guard";
import { listPublishedSites, setSiteDisabled } from "@/router/sites";

/* Published sites tracker — owner's control tower.
   GET  → every site published through the studio (tracked since 2026-12-06), newest first.
   POST → { id, action: "disable" | "enable" } — stop/restart a site instantly (/p/<id> → 404 / live again). */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const sites = await listPublishedSites();
  return Response.json({
    sites: sites.map((site) => ({
      ...site,
      url: `/p/${site.id}`,
    })),
  });
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; action?: unknown };
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const action = body.action === "disable" ? "disable" : body.action === "enable" ? "enable" : null;
  if (!/^[a-z0-9]{12}$/.test(id) || !action) {
    return Response.json({ error: "Send { id: <12 chars>, action: \"disable\" | \"enable\" }" }, { status: 400 });
  }
  const updated = await setSiteDisabled(id, action === "disable");
  if (!updated) {
    return Response.json(
      { error: "هاد الموقع ماشي تابع للتتبع (تنشر قبل التتبع) — ما نقدرش نوقفو من هنا. الحل الوحيد: نديرو purge للـBlob مباشرة." },
      { status: 404 },
    );
  }
  return Response.json({ ok: true, id, disabled: action === "disable" });
}
