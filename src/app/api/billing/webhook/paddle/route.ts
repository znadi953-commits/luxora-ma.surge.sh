import { catalogItem, creditPurchase, findBillingUser, itemForProductId, setPlan } from "@/billing/core";
import { paddleVerify } from "@/billing/paddle";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Json = Record<string, unknown>;

/* Paddle → this site. Signed (Paddle-Signature). Every completed transaction adds the tokens of
   its pack or plan (plan renewals are transactions too); subscription events keep the plan's
   status and management link up to date. */
export async function POST(request: Request) {
  const raw = await request.text();
  const billing = await getBilling();
  if (!paddleVerify(raw, request.headers.get("paddle-signature"), billing.paddle.webhookSecret)) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  let payload: Json;
  try {
    payload = JSON.parse(raw) as Json;
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  const event = String(payload.event_type ?? "");
  const data = (payload.data ?? {}) as Json;
  const custom = (data.custom_data ?? {}) as Json;
  const pricing = await getPricing();
  const items = (data.items as Json[] | undefined) ?? [];
  const priceId = String(((items[0]?.price as Json | undefined)?.id ?? (items[0] as Json | undefined)?.price_id) ?? "");
  const itemId = itemForProductId(billing, "paddle", priceId) ?? (typeof custom.item === "string" ? custom.item : "");
  const item = catalogItem(pricing, itemId);

  const user = await findBillingUser({
    userId: custom.user_id,
    subscriptionId: event.startsWith("subscription.") ? data.id : data.subscription_id,
    customerId: data.customer_id,
  });
  if (!user) {
    console.warn("[billing] paddle: no account for event", event, data.id);
    return Response.json({ ok: true, note: "no matching account" });
  }

  if (event === "transaction.completed" && item) {
    const totals = ((data.details as Json | undefined)?.totals ?? {}) as Json;
    await creditPurchase({
      paymentId: `paddle:${data.id}`,
      user,
      provider: "paddle",
      item,
      amountCents: Number(totals.grand_total ?? totals.total ?? 0),
      currency: String(totals.currency_code ?? data.currency_code ?? "USD"),
    });
    await setPlan(user.id, {
      provider: "paddle",
      customerId: typeof data.customer_id === "string" ? data.customer_id : null,
      ...(item.kind === "plan" ? { plan: item.item.id, status: "active", subscriptionId: typeof data.subscription_id === "string" ? data.subscription_id : null } : {}),
    });
  } else if (event.startsWith("subscription.")) {
    const status = String(data.status ?? "");
    const urls = (data.management_urls ?? {}) as Json;
    await setPlan(user.id, {
      plan: status === "canceled" ? "free" : item?.kind === "plan" ? item.item.id : undefined,
      status,
      renewsAt: typeof data.next_billed_at === "string" ? data.next_billed_at : null,
      provider: "paddle",
      customerId: typeof data.customer_id === "string" ? data.customer_id : null,
      subscriptionId: typeof data.id === "string" ? data.id : null,
      portalUrl: typeof urls.cancel === "string" ? urls.cancel : typeof urls.update_payment_method === "string" ? urls.update_payment_method : null,
    });
  }
  return Response.json({ ok: true });
}
