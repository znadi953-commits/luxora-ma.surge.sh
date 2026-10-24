import { createHmac, timingSafeEqual } from "node:crypto";

/* Paddle Billing (merchant of record, supports sellers in Morocco). Everything can be set up from
   the admin page through the API: products, prices and the webhook. Checkout opens Paddle's
   overlay on the Billing page (Paddle.js with the client-side token). */

export const PADDLE_EVENTS = [
  "transaction.completed",
  "subscription.created",
  "subscription.updated",
  "subscription.activated",
  "subscription.canceled",
  "subscription.past_due",
  "subscription.paused",
  "subscription.resumed",
] as const;

type Json = Record<string, unknown>;

function base(sandbox: boolean): string {
  return sandbox ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
}

async function call(apiKey: string, sandbox: boolean, path: string, init: RequestInit = {}): Promise<Json> {
  const response = await fetch(`${base(sandbox)}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) {
    const error = body.error as { detail?: string; code?: string } | undefined;
    throw new Error(`Paddle ${response.status}: ${error?.detail || error?.code || response.statusText}`);
  }
  return body;
}

export async function paddleCreateTransaction(input: {
  apiKey: string;
  sandbox: boolean;
  priceId: string;
  custom: Record<string, string>;
  email: string;
}): Promise<string> {
  const body = await call(input.apiKey, input.sandbox, "/transactions", {
    method: "POST",
    body: JSON.stringify({
      items: [{ price_id: input.priceId, quantity: 1 }],
      custom_data: input.custom,
      collection_mode: "automatic",
    }),
  });
  const id = (body.data as Json)?.id;
  if (typeof id !== "string") throw new Error("Paddle did not return a transaction.");
  return id;
}

/** Makes one product + price per pack/plan (monthly for plans). Returns { itemId: priceId }. */
export async function paddleSetupCatalog(input: {
  apiKey: string;
  sandbox: boolean;
  items: { id: string; name: string; description: string; price: number; monthly: boolean }[];
}): Promise<Record<string, string>> {
  const prices: Record<string, string> = {};
  for (const item of input.items) {
    const product = await call(input.apiKey, input.sandbox, "/products", {
      method: "POST",
      body: JSON.stringify({ name: item.name, tax_category: "standard", description: item.description, custom_data: { zin_item: item.id } }),
    });
    const productId = String((product.data as Json)?.id ?? "");
    const price = await call(input.apiKey, input.sandbox, "/prices", {
      method: "POST",
      body: JSON.stringify({
        product_id: productId,
        description: item.monthly ? `${item.name} — monthly` : item.name,
        unit_price: { amount: String(Math.round(item.price * 100)), currency_code: "USD" },
        ...(item.monthly ? { billing_cycle: { interval: "month", frequency: 1 } } : {}),
        custom_data: { zin_item: item.id },
      }),
    });
    prices[item.id] = String((price.data as Json)?.id ?? "");
  }
  return prices;
}

export async function paddleCreateWebhook(input: { apiKey: string; sandbox: boolean; url: string }): Promise<string> {
  const body = await call(input.apiKey, input.sandbox, "/notification-settings", {
    method: "POST",
    body: JSON.stringify({
      description: "Zin tokens and plans",
      destination: input.url,
      type: "url",
      subscribed_events: PADDLE_EVENTS,
      include_sensitive_fields: false,
    }),
  });
  const secret = (body.data as Json)?.endpoint_secret_key;
  if (typeof secret !== "string") throw new Error("Paddle did not return the webhook secret.");
  return secret;
}

/** Paddle-Signature: "ts=…;h1=…", h1 = hex HMAC-SHA256 of "ts:rawBody". */
export function paddleVerify(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(";").map((part) => part.split("=").map((value) => value.trim()) as [string, string]));
  const ts = parts.ts;
  const h1 = parts.h1;
  if (!ts || !h1) return false;
  /* Paddle retries for days; only reject signatures from the far future or the distant past. */
  const age = Math.abs(Date.now() / 1000 - Number(ts));
  if (!Number.isFinite(age) || age > 60 * 60 * 24 * 4) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${rawBody}`, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(h1, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
