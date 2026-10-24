import { randomBytes } from "node:crypto";

import { requireAdmin } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { lsCreateWebhook, lsStores, lsVariants } from "@/billing/lemonsqueezy";
import { paddleCreateWebhook, paddleSetupCatalog } from "@/billing/paddle";
import { getBilling, getPricing, maskBilling, normalizeBilling, saveBilling, type BillingConfig } from "@/db/settings";
import { SITE_URL } from "@/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function webhookUrls(origin: string) {
  return {
    lemonsqueezy: `${origin}/api/billing/webhook/lemonsqueezy`,
    paddle: `${origin}/api/billing/webhook/paddle`,
  };
}

function publicOrigin(request: Request): string {
  const origin = new URL(request.url).origin;
  return /^http:\/\/(127\.|localhost)/.test(origin) ? SITE_URL : origin;
}

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  return Response.json({ billing: maskBilling(await getBilling()), webhooks: webhookUrls(publicOrigin(request)) });
}

/* Save settings (secrets are only replaced when a new value is typed), or run a setup action:
   load Lemon Squeezy stores/products, create the webhook, or create Paddle products + webhook. */
export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);
  const current = await getBilling();
  const origin = publicOrigin(request);
  try {
    switch (body.action) {
      case "save": {
        const input = normalizeBilling(body.billing);
        const keep = (typed: string, saved: string) => (typed && !typed.includes("…") ? typed : saved);
        const next: BillingConfig = {
          active: input.active,
          lemonsqueezy: {
            ...input.lemonsqueezy,
            apiKey: keep(input.lemonsqueezy.apiKey, current.lemonsqueezy.apiKey),
            webhookSecret: keep(input.lemonsqueezy.webhookSecret, current.lemonsqueezy.webhookSecret),
          },
          paddle: {
            ...input.paddle,
            apiKey: keep(input.paddle.apiKey, current.paddle.apiKey),
            webhookSecret: keep(input.paddle.webhookSecret, current.paddle.webhookSecret),
          },
        };
        if (body.clearLemonKey === true) next.lemonsqueezy.apiKey = "";
        if (body.clearPaddleKey === true) next.paddle.apiKey = "";
        await saveBilling(next);
        return Response.json({ ok: true, billing: maskBilling(next) });
      }
      case "ls-stores": {
        if (!current.lemonsqueezy.apiKey) return Response.json({ error: "Save the Lemon Squeezy API key first." }, { status: 400 });
        return Response.json({ stores: await lsStores(current.lemonsqueezy.apiKey) });
      }
      case "ls-variants": {
        if (!current.lemonsqueezy.apiKey || !current.lemonsqueezy.storeId) return Response.json({ error: "Save the API key and pick the store first." }, { status: 400 });
        return Response.json({ variants: await lsVariants(current.lemonsqueezy.apiKey, current.lemonsqueezy.storeId) });
      }
      case "ls-webhook": {
        if (!current.lemonsqueezy.apiKey || !current.lemonsqueezy.storeId) return Response.json({ error: "Save the API key and pick the store first." }, { status: 400 });
        const secret = randomBytes(24).toString("base64url");
        await lsCreateWebhook({ apiKey: current.lemonsqueezy.apiKey, storeId: current.lemonsqueezy.storeId, url: webhookUrls(origin).lemonsqueezy, secret, testMode: current.lemonsqueezy.testMode });
        const next = { ...current, lemonsqueezy: { ...current.lemonsqueezy, webhookSecret: secret } };
        await saveBilling(next);
        return Response.json({ ok: true, billing: maskBilling(next) });
      }
      case "paddle-catalog": {
        if (!current.paddle.apiKey) return Response.json({ error: "Save the Paddle API key first." }, { status: 400 });
        const pricing = await getPricing();
        const prices = await paddleSetupCatalog({
          apiKey: current.paddle.apiKey,
          sandbox: current.paddle.sandbox,
          items: [
            ...pricing.packs.map((pack) => ({ id: pack.id, name: `Zin — ${pack.name}`, description: `${pack.tokens.toLocaleString("en-US")} tokens for the Zin AI studio`, price: pack.price, monthly: false })),
            ...pricing.plans.map((plan) => ({ id: plan.id, name: `Zin ${plan.name}`, description: `${plan.tokens.toLocaleString("en-US")} tokens every month for the Zin AI studio`, price: plan.price, monthly: true })),
          ],
        });
        const next = { ...current, paddle: { ...current.paddle, prices: { ...current.paddle.prices, ...prices } } };
        await saveBilling(next);
        return Response.json({ ok: true, billing: maskBilling(next) });
      }
      case "paddle-webhook": {
        if (!current.paddle.apiKey) return Response.json({ error: "Save the Paddle API key first." }, { status: 400 });
        const secret = await paddleCreateWebhook({ apiKey: current.paddle.apiKey, sandbox: current.paddle.sandbox, url: webhookUrls(origin).paddle });
        const next = { ...current, paddle: { ...current.paddle, webhookSecret: secret } };
        await saveBilling(next);
        return Response.json({ ok: true, billing: maskBilling(next) });
      }
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
