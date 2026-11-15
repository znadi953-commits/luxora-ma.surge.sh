import { addTokens } from "@/auth/users";
import { catalogItem, creditPurchase, findBillingUser, itemForProductId, markRefunded, setPlan } from "@/billing/core";
import { lsVerify } from "@/billing/lemonsqueezy";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Json = Record<string, unknown>;

/* Lemon Squeezy → this site. Signed with the webhook secret (X-Signature). Packs are credited on
   order_created, plan tokens on every subscription_payment_success (first month and renewals). */
export async function POST(request: Request) {
  const raw = await request.text();
  const billing = await getBilling();
  if (!lsVerify(raw, request.headers.get("x-signature"), billing.lemonsqueezy.webhookSecret)) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  let payload: Json;
  try {
    payload = JSON.parse(raw) as Json;
  } catch {
    return Response.json({ error: "Bad JSON" }, { status: 400 });
  }
  const meta = (payload.meta ?? {}) as Json;
  const event = String(meta.event_name ?? request.headers.get("x-event-name") ?? "");
  const custom = (meta.custom_data ?? {}) as Json;
  const data = (payload.data ?? {}) as Json;
  const attributes = (data.attributes ?? {}) as Json;
  const pricing = await getPricing();

  const user = await findBillingUser({
    userId: custom.user_id,
    subscriptionId: data.type === "subscriptions" ? data.id : attributes.subscription_id,
    customerId: attributes.customer_id,
    email: attributes.user_email,
  });
  if (!user) {
    console.warn("[billing] lemonsqueezy: no account for event", event, data.id);
    return Response.json({ ok: true, note: "no matching account" });
  }

  if (event === "order_created" && attributes.status === "paid") {
    const variantId = String((attributes.first_order_item as Json | undefined)?.variant_id ?? "");
    const itemId = itemForProductId(billing, "lemonsqueezy", variantId) ?? (typeof custom.item === "string" ? custom.item : "");
    const item = catalogItem(pricing, itemId);
    await setPlan(user.id, { provider: "lemonsqueezy", customerId: String(attributes.customer_id ?? "") || null });
    if (item?.kind === "pack") {
      await creditPurchase({ paymentId: `ls:order:${data.id}`, user, provider: "lemonsqueezy", item, amountCents: Number(attributes.total ?? 0), currency: String(attributes.currency ?? "USD") });
    }
  } else if (event === "subscription_payment_success") {
    /* the invoice has no variant: read the plan from the subscription */
    let itemId = typeof custom.item === "string" ? custom.item : "";
    const subscriptionId = String(attributes.subscription_id ?? "");
    if (billing.lemonsqueezy.apiKey && subscriptionId) {
      const response = await fetch(`https://api.lemonsqueezy.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
        headers: { Accept: "application/vnd.api+json", Authorization: `Bearer ${billing.lemonsqueezy.apiKey}` },
        signal: AbortSignal.timeout(15_000),
      }).catch(() => null);
      const body = response?.ok ? ((await response.json().catch(() => null)) as Json | null) : null;
      const variantId = String(((body?.data as Json | undefined)?.attributes as Json | undefined)?.variant_id ?? "");
      itemId = itemForProductId(billing, "lemonsqueezy", variantId) ?? itemId;
    }
    const item = catalogItem(pricing, itemId);
    if (item?.kind === "plan" && (attributes.status === "paid" || !attributes.status)) {
      await creditPurchase({ paymentId: `ls:invoice:${data.id}`, user, provider: "lemonsqueezy", item, amountCents: Number(attributes.total ?? 0), currency: String(attributes.currency ?? "USD") });
      await setPlan(user.id, { plan: item.item.id, status: "active", provider: "lemonsqueezy", subscriptionId });
    }
  } else if (event.startsWith("subscription_")) {
    const itemId = itemForProductId(billing, "lemonsqueezy", String(attributes.variant_id ?? "")) ?? (typeof custom.item === "string" ? custom.item : "");
    const item = catalogItem(pricing, itemId);
    const status = String(attributes.status ?? "");
    const urls = (attributes.urls ?? {}) as Json;
    await setPlan(user.id, {
      plan: status === "expired" ? "free" : item?.kind === "plan" ? item.item.id : undefined,
      status,
      renewsAt: typeof attributes.renews_at === "string" ? attributes.renews_at : typeof attributes.ends_at === "string" ? attributes.ends_at : null,
      provider: "lemonsqueezy",
      customerId: String(attributes.customer_id ?? "") || null,
      subscriptionId: String(data.id ?? "") || null,
      portalUrl: typeof urls.customer_portal === "string" ? urls.customer_portal : null,
    });
  } else if (event === "order_refunded") {
    const refunded = await markRefunded(`ls:order:${data.id}`);
    if (refunded?.userId && refunded.tokens > 0) await addTokens(refunded.userId, -refunded.tokens, "refund", "Payment refunded — tokens removed");
  }
  return Response.json({ ok: true });
}
