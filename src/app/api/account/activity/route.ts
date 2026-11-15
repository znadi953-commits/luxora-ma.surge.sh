import { requireUser } from "@/auth/guard";
import { ledgerFor, publicUser } from "@/auth/users";
import { paymentsFor } from "@/billing/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in user's token history and payments. */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const [ledger, payments] = await Promise.all([ledgerFor(user.id, 60), paymentsFor(user.id, 20)]);
  return Response.json(
    {
      user: publicUser(user),
      portalUrl: user.portal_url,
      ledger: ledger.map((row) => ({ id: row.id, delta: Number(row.delta), balance: Number(row.balance_after), kind: row.kind, feature: row.feature, note: row.note, at: row.created_at })),
      payments: payments.map((row) => ({ id: row.id, kind: row.kind, product: row.product, amount: (row.amount_cents ?? 0) / 100, currency: row.currency, tokens: Number(row.tokens), status: row.status, at: row.created_at })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
