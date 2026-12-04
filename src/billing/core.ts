import { addTokens, getUserByEmail, getUserById, type UserRow } from "@/auth/users";
import { one, query, t } from "@/db";
import type { BillingConfig, BillingProviderId } from "@/db/settings";

import type { Pack, Plan, Pricing } from "./catalog";

/* What the payment webhooks do: find the account, record the payment once (webhooks can arrive
   more than once), add the tokens, keep the plan's status up to date. */

export type CatalogItem = { kind: "pack"; item: Pack } | { kind: "plan"; item: Plan };

export function catalogItem(pricing: Pricing, itemId: string): CatalogItem | null {
  const pack = pricing.packs.find((entry) => entry.id === itemId);
  if (pack) return { kind: "pack", item: pack };
  const plan = pricing.plans.find((entry) => entry.id === itemId);
  if (plan) return { kind: "plan", item: plan };
  return null;
}

/** The provider's product id (Lemon Squeezy variant / Paddle price) for a pack or plan. */
export function providerProductId(billing: BillingConfig, provider: BillingProviderId, itemId: string): string {
  if (provider === "stripe") return billing.stripe.secretKey ? itemId : "";
  if (provider === "cmi") return billing.cmi.merchantId && billing.cmi.storeKey ? itemId : "";
  return provider === "lemonsqueezy" ? billing.lemonsqueezy.variants[itemId] ?? "" : billing.paddle.prices[itemId] ?? "";
}

/** Which pack or plan a provider product id belongs to. */
export function itemForProductId(billing: BillingConfig, provider: BillingProviderId, productId: string): string | null {
  if (provider === "stripe" || provider === "cmi") return productId || null;
  const map = provider === "lemonsqueezy" ? billing.lemonsqueezy.variants : billing.paddle.prices;
  for (const [itemId, id] of Object.entries(map)) if (String(id) === String(productId)) return itemId;
  return null;
}

export async function findBillingUser(hints: { userId?: unknown; subscriptionId?: unknown; customerId?: unknown; email?: unknown }): Promise<UserRow | null> {
  if (typeof hints.userId === "string" && hints.userId) {
    const user = await getUserById(hints.userId);
    if (user) return user;
  }
  if (hints.subscriptionId) {
    const user = await one<UserRow>(`select * from ${t("users")} where subscription_id = $1 limit 1`, [String(hints.subscriptionId)]);
    if (user) return user;
  }
  if (hints.customerId) {
    const user = await one<UserRow>(`select * from ${t("users")} where billing_customer = $1 limit 1`, [String(hints.customerId)]);
    if (user) return user;
  }
  if (typeof hints.email === "string" && hints.email) return getUserByEmail(hints.email);
  return null;
}

/** Records a payment once. True when it is new (so its tokens should be added). */
export async function recordPayment(payment: {
  id: string;
  userId: string | null;
  provider: BillingProviderId | "admin";
  kind: "pack" | "plan" | "refund" | "gift";
  product: string;
  amountCents: number;
  currency: string;
  tokens: number;
  status: "paid" | "refunded";
}): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `insert into ${t("payments")} (id, user_id, provider, kind, product, amount_cents, currency, tokens, status)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (id) do nothing
     returning id`,
    [payment.id, payment.userId, payment.provider, payment.kind, payment.product, Math.round(payment.amountCents), payment.currency.toUpperCase().slice(0, 8), Math.round(payment.tokens), payment.status],
  );
  return rows.length > 0;
}

/** A paid pack or plan period: record it and add its tokens (once). */
export async function creditPurchase(input: {
  paymentId: string;
  user: UserRow;
  provider: BillingProviderId;
  item: CatalogItem;
  amountCents: number;
  currency: string;
}): Promise<boolean> {
  const tokens = input.item.item.tokens;
  const fresh = await recordPayment({
    id: input.paymentId,
    userId: input.user.id,
    provider: input.provider,
    kind: input.item.kind,
    product: input.item.item.id,
    amountCents: input.amountCents,
    currency: input.currency,
    tokens,
    status: "paid",
  });
  if (!fresh) return false;
  const note = input.item.kind === "pack" ? `Bought ${input.item.item.name}` : `${input.item.item.name} plan — monthly tokens`;
  await addTokens(input.user.id, tokens, input.item.kind === "pack" ? "purchase" : "plan", note, null, input.paymentId);
  return true;
}

export async function markRefunded(paymentId: string): Promise<{ userId: string | null; tokens: number } | null> {
  const row = await one<{ user_id: string | null; tokens: string }>(
    `update ${t("payments")} set status = 'refunded' where id = $1 and status <> 'refunded' returning user_id, tokens`,
    [paymentId],
  );
  return row ? { userId: row.user_id, tokens: Number(row.tokens) } : null;
}

export async function setPlan(userId: string, plan: {
  plan?: string;
  status?: string | null;
  renewsAt?: string | null;
  provider?: BillingProviderId;
  customerId?: string | null;
  subscriptionId?: string | null;
  portalUrl?: string | null;
}): Promise<void> {
  await query(
    `update ${t("users")} set
       plan = coalesce($2, plan),
       plan_status = coalesce($3, plan_status),
       plan_renews_at = coalesce($4::timestamptz, plan_renews_at),
       billing_provider = coalesce($5, billing_provider),
       billing_customer = coalesce($6, billing_customer),
       subscription_id = coalesce($7, subscription_id),
       portal_url = coalesce($8, portal_url)
     where id = $1`,
    [userId, plan.plan ?? null, plan.status ?? null, plan.renewsAt ?? null, plan.provider ?? null, plan.customerId ?? null, plan.subscriptionId ?? null, plan.portalUrl ?? null],
  );
}

export type PaymentRow = { id: string; user_id: string | null; email?: string | null; provider: string; kind: string; product: string | null; amount_cents: number | null; currency: string | null; tokens: string; status: string; created_at: string };

export async function paymentsFor(userId: string, limit = 20): Promise<PaymentRow[]> {
  return query<PaymentRow>(`select * from ${t("payments")} where user_id = $1 order by created_at desc limit $2`, [userId, limit]);
}

export async function recentPayments(limit = 50): Promise<PaymentRow[]> {
  return query<PaymentRow>(
    `select p.*, u.email from ${t("payments")} p left join ${t("users")} u on u.id = p.user_id order by p.created_at desc limit $1`,
    [limit],
  );
}
