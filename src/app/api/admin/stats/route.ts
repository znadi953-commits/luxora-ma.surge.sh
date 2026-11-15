import { requireAdmin } from "@/auth/guard";
import { stats } from "@/auth/users";
import { recentPayments } from "@/billing/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const [numbers, payments] = await Promise.all([stats(), recentPayments(30)]);
  return Response.json({
    stats: numbers,
    payments: payments.map((row) => ({ id: row.id, email: row.email ?? null, provider: row.provider, kind: row.kind, product: row.product, amount: (row.amount_cents ?? 0) / 100, currency: row.currency, tokens: Number(row.tokens), status: row.status, at: row.created_at })),
  });
}
