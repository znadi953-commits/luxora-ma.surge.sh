import { activatePaidOrder } from "@/billing/activate";
import { cmiVerifyCallback } from "@/billing/cmi";
import { computeOrder } from "@/billing/enterprise-plans";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

/* Official CMI Maroc Server-to-Server Callback (`callbackUrl`).
   CMI requires plain-text responses:
   - `ACTION=POSTAUTH` when hash is valid & approved -> captures the PreAuth transaction automatically.
   - `APPROVED` if already processed.
   - `FAILURE` when hash is invalid or bank declined. */

export async function POST(request: Request) {
  const raw = await request.text();
  const paramsObj: Record<string, string> = {};
  for (const [k, v] of new URLSearchParams(raw).entries()) {
    paramsObj[k] = v;
  }

  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);
  if (!billing.cmi.storeKey) {
    return new Response("FAILURE", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const verified = cmiVerifyCallback(paramsObj, billing.cmi.storeKey);
  if (!verified.validHash) {
    return new Response("FAILURE", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  if (!verified.approved) {
    /* Hash is valid but the bank did not approve: refuse capture so CMI never treats it as settled. */
    return new Response("FAILURE", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const computed = computeOrder(verified.itemId, verified.months, pricing);
  const tokens = verified.tokens || computed?.totalTokens || 50_000;
  const amountMad = verified.amountMad || computed?.totalMad || 199;

  const result = await activatePaidOrder({
    paymentId: `cmi_${verified.orderId || verified.transId}`,
    provider: "cmi",
    userId: verified.userId || null,
    email: verified.email || null,
    companyName: verified.companyName || null,
    itemId: verified.itemId,
    kind: verified.kind,
    months: verified.months,
    tokens,
    amountCents: Math.round(amountMad * 100),
    currency: "MAD",
    amountMad,
    customerId: verified.email || null,
    subscriptionId: verified.orderId || null,
  });

  return new Response(result.alreadyProcessed ? "APPROVED" : "ACTION=POSTAUTH", {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
