import { createHmac, timingSafeEqual } from "node:crypto";

const STRIPE_API = "https://api.stripe.com/v1";

function encodeForm(entries: Record<string, string | number | boolean | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(entries)) {
    if (val !== undefined && val !== null && val !== "") {
      params.append(key, String(val));
    }
  }
  return params.toString();
}

async function stripeRequest<T>(secretKey: string, path: string, method: "GET" | "POST" = "GET", form?: Record<string, string | number | boolean | undefined | null>): Promise<T> {
  const res = await fetch(`${STRIPE_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey.trim()}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" && form ? encodeForm(form) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `Stripe API error (${res.status})`);
  }
  return data;
}

export type StripeCheckoutInput = {
  secretKey: string;
  currency: "mad" | "eur" | "usd";
  unitAmountCents: number;
  productName: string;
  description: string;
  recurringMonths?: number | null;
  customerEmail?: string;
  userId?: string;
  companyName?: string;
  itemId: string;
  kind: "plan" | "pack";
  months: number;
  tokens: number;
  amountMad: number;
  successUrl: string;
  cancelUrl: string;
};

export type StripeSessionObject = {
  id: string;
  url: string | null;
  status: string;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  customer: string | null;
  customer_email: string | null;
  customer_details?: { email?: string | null; name?: string | null } | null;
  subscription: string | null;
  client_reference_id: string | null;
  metadata?: Record<string, string>;
};

export async function stripeCreateCheckoutSession(input: StripeCheckoutInput): Promise<{ sessionId: string; url: string }> {
  const isSubscription = input.kind === "plan" && (input.recurringMonths ?? 1) === 1;
  const form: Record<string, string | number | boolean | undefined> = {
    mode: isSubscription ? "subscription" : "payment",
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    allow_promotion_codes: "true",
    billing_address_collection: "auto",
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": input.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": Math.max(100, Math.round(input.unitAmountCents)),
    "line_items[0][price_data][product_data][name]": input.productName.slice(0, 120),
    "line_items[0][price_data][product_data][description]": input.description.slice(0, 240),
    "metadata[user_id]": input.userId || "",
    "metadata[email]": input.customerEmail || "",
    "metadata[company_name]": (input.companyName || "").slice(0, 100),
    "metadata[item_id]": input.itemId,
    "metadata[kind]": input.kind,
    "metadata[months]": String(input.months),
    "metadata[tokens]": String(input.tokens),
    "metadata[amount_mad]": String(input.amountMad),
  };

  if (isSubscription) {
    form["line_items[0][price_data][recurring][interval]"] = "month";
    form["line_items[0][price_data][recurring][interval_count]"] = 1;
    form["subscription_data[metadata][user_id]"] = input.userId || "";
    form["subscription_data[metadata][item_id]"] = input.itemId;
    form["subscription_data[metadata][tokens]"] = String(input.tokens);
  }

  if (input.userId) form.client_reference_id = input.userId;
  if (input.customerEmail) form.customer_email = input.customerEmail;

  const session = await stripeRequest<StripeSessionObject>(input.secretKey, "/checkout/sessions", "POST", form);
  if (!session.url) throw new Error("Stripe n'a pas retourné d'URL de paiement.");
  return { sessionId: session.id, url: session.url };
}

export async function stripeRetrieveSession(secretKey: string, sessionId: string): Promise<StripeSessionObject> {
  return stripeRequest<StripeSessionObject>(secretKey, `/checkout/sessions/${encodeURIComponent(sessionId)}`, "GET");
}

export async function stripeTestConnection(secretKey: string): Promise<{ ok: true; accountId: string; businessName: string; country: string; livemode: boolean }> {
  const acct = await stripeRequest<{
    id: string;
    country?: string;
    charges_enabled?: boolean;
    business_profile?: { name?: string | null };
    settings?: { dashboard?: { display_name?: string | null } };
  }>(secretKey, "/account", "GET");
  return {
    ok: true,
    accountId: acct.id,
    businessName: acct.business_profile?.name || acct.settings?.dashboard?.display_name || acct.id,
    country: acct.country || "—",
    livemode: secretKey.trim().startsWith("sk_live_"),
  };
}

export async function stripeCreateWebhookEndpoint(secretKey: string, webhookUrl: string): Promise<{ id: string; secret: string }> {
  const params = new URLSearchParams();
  params.append("url", webhookUrl);
  params.append("description", "Luxora Studio / ChatAgent — Activation automatique des abonnements");
  for (const ev of ["checkout.session.completed", "invoice.paid", "customer.subscription.deleted", "charge.refunded"]) {
    params.append("enabled_events[]", ev);
  }
  const res = await fetch(`${STRIPE_API}/webhook_endpoints`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey.trim()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; secret?: string; error?: { message?: string } };
  if (!res.ok || !data.id || !data.secret) {
    throw new Error(data?.error?.message || `Impossible de créer le webhook Stripe (${res.status})`);
  }
  return { id: data.id, secret: data.secret };
}

/** Verifies Stripe-Signature (`t=...,v1=...`) in constant time with 5-minute replay tolerance. */
export function stripeVerifyWebhook(rawBody: string, signatureHeader: string | null, webhookSecret: string, toleranceSec = 300): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(",").map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith("t="));
  const v1Parts = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestampPart || v1Parts.length === 0) return false;

  const ts = Number(timestampPart.slice(2));
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > toleranceSec) return false;

  const expectedHex = createHmac("sha256", webhookSecret.trim())
    .update(`${ts}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  for (const sig of v1Parts) {
    if (!/^[0-9a-f]+$/i.test(sig) || sig.length !== expectedHex.length) continue;
    const actualBuf = Buffer.from(sig, "hex");
    if (actualBuf.length === expectedBuf.length && timingSafeEqual(actualBuf, expectedBuf)) {
      return true;
    }
  }
  return false;
}
