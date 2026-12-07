import { requireAdmin } from "@/auth/guard";
import { query, t } from "@/db";

/* The sensitive-tool audit trail — owner's control tower.
   GET ?limit=50 → latest entries first: who, which tool, masked argument summary, the ask,
   whether it was refused, and how it ended. No secrets by construction (see src/agent/audit.ts). */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AuditRow = {
  id: string;
  user_id: string;
  device_id: string;
  tool: string;
  args_summary: string;
  ask: string;
  ok: boolean | null;
  refused: boolean;
  ms: number;
  created_at: string;
};

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const limit = Math.min(200, Math.max(1, Number(new URL(request.url).searchParams.get("limit") ?? 50) || 50));
  const rows = await query<AuditRow>(
    `select id, user_id, device_id, tool, args_summary, ask, ok, refused, ms, created_at
     from ${t("agent_audit")} order by created_at desc, id desc limit $1`,
    [limit],
  );
  return Response.json({ entries: rows });
}
