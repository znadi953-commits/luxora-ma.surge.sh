import { createHmac, timingSafeEqual } from "node:crypto";

/* Lemon Squeezy (merchant of record: it handles cards, PayPal, taxes and invoices, and pays the
   seller by PayPal or bank — works for sellers in Morocco). Products and variants are made in
   the Lemon Squeezy dashboard; checkouts and the webhook are made here through the API. */

const API = "https://api.lemonsqueezy.com/v1";

export const LS_EVENTS = [
  "order_created",
  "order_refunded",
  "subscription_created",
  "subscription_updated",
  "subscription_cancelled",
  "subscription_resumed",
  "subscription_expired",
  "subscription_paused",
  "subscription_unpaused",
  "subscription_payment_success",
] as const;

type Json = Record<string, unknown>;

async function call(apiKey: string, path: string, init: RequestInit = {}): Promise<Json> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: `Bearer ${apiKey}`,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await response.json().catch(() => ({}))) as Json;
  if (!response.ok) {
    const errors = (body.errors as { detail?: string; title?: string }[] | undefined) ?? [];
    throw new Error(`Lemon Squeezy ${response.status}: ${errors.map((error) => error.detail || error.title).filter(Boolean).join("; ") || response.statusText}`);
  }
  return body;
}

export type LsStore = { id: string; name: string; url: string; currency: string };
export type LsVariant = { id: string; name: string; product: string; price: number; interval: string | null; status: string };

export async function lsStores(apiKey: string): Promise<LsStore[]> {
  const body = await call(apiKey, "/stores");
  return ((body.data as Json[]) ?? []).map((store) => {
    const attributes = store.attributes as Json;
    return { id: String(store.id), name: String(attributes.name ?? ""), url: String(attributes.url ?? ""), currency: String(attributes.currency ?? "USD") };
  });
}

export async function lsVariants(apiKey: string, storeId: string): Promise<LsVariant[]> {
  const products = await call(apiKey, `/products?filter[store_id]=${encodeURIComponent(storeId)}&page[size]=100`);
  const names = new Map<string, string>();
  for (const product of (products.data as Json[]) ?? []) names.set(String(product.id), String((product.attributes as Json).name ?? ""));
  const variants: LsVariant[] = [];
  for (const productId of names.keys()) {
    const body = await call(apiKey, `/variants?filter[product_id]=${encodeURIComponent(productId)}&page[size]=100`);
    for (const variant of (body.data as Json[]) ?? []) {
      const attributes = variant.attributes as Json;
      if (attributes.status === "pending") continue;
      variants.push({
        id: String(variant.id),
        name: String(attributes.name ?? ""),
        product: names.get(productId) ?? "",
        price: Number(attributes.price ?? 0) / 100,
        interval: attributes.is_subscription ? String(attributes.interval ?? "month") : null,
        status: String(attributes.status ?? ""),
      });
    }
  }
  return variants;
}

export async function lsCheckout(input: {
  apiKey: string;
  storeId: string;
  variantId: string;
  email: string;
  name: string;
  custom: Record<string, string>;
  redirectUrl: string;
  testMode: boolean;
}): Promise<string> {
  const body = await call(input.apiKey, "/checkouts", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          checkout_data: { email: input.email, ...(input.name ? { name: input.name } : {}), custom: input.custom },
          product_options: { redirect_url: input.redirectUrl, enabled_variants: [Number(input.variantId)] },
          checkout_options: { embed: false, media: false, logo: true },
          test_mode: input.testMode,
        },
        relationships: {
          store: { data: { type: "stores", id: String(input.storeId) } },
          variant: { data: { type: "variants", id: String(input.variantId) } },
        },
      },
    }),
  });
  const url = ((body.data as Json)?.attributes as Json)?.url;
  if (typeof url !== "string") throw new Error("Lemon Squeezy did not return a checkout link.");
  return url;
}

export async function lsCreateWebhook(input: { apiKey: string; storeId: string; url: string; secret: string; testMode: boolean }): Promise<string> {
  const body = await call(input.apiKey, "/webhooks", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "webhooks",
        attributes: { url: input.url, events: LS_EVENTS, secret: input.secret, test_mode: input.testMode },
        relationships: { store: { data: { type: "stores", id: String(input.storeId) } } },
      },
    }),
  });
  return String((body.data as Json)?.id ?? "");
}

/** X-Signature = hex HMAC-SHA256 of the raw body with the webhook's signing secret. */
export function lsVerify(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
