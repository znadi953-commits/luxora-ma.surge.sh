import { randomBytes } from "node:crypto";

import { requireAdmin } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { activatePaidOrder } from "@/billing/activate";
import { cmiSelfTest } from "@/billing/cmi";
import { recentPayments } from "@/billing/core";
import { computeOrder } from "@/billing/enterprise-plans";
import { lsCreateWebhook, lsStores, lsVariants } from "@/billing/lemonsqueezy";
import { paddleCreateWebhook, paddleSetupCatalog } from "@/billing/paddle";
import { stripeCreateWebhookEndpoint, stripeTestConnection } from "@/billing/stripe";
import { CMI_LIVE_GATEWAY, CMI_TEST_GATEWAY, getBilling, getPricing, maskBilling, normalizeBilling, saveBilling, type BillingConfig } from "@/db/settings";
import { SITE_URL } from "@/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function webhookUrls(origin: string) {
  return {
    stripe: `${origin}/api/billing/webhook/stripe`,
    cmiCallback: `${origin}/api/billing/webhook/cmi`,
    cmiReturnOk: `${origin}/api/billing/cmi/return?outcome=ok`,
    cmiReturnFail: `${origin}/api/billing/cmi/return?outcome=fail`,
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
  const [billing, payments] = await Promise.all([getBilling(), recentPayments(25).catch(() => [])]);
  return Response.json({
    billing: maskBilling(billing),
    webhooks: webhookUrls(publicOrigin(request)),
    recentPayments: payments,
  });
}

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
        const cmiLive = typeof (body.billing as { cmi?: { liveMode?: boolean } })?.cmi?.liveMode === "boolean"
          ? Boolean((body.billing as { cmi?: { liveMode?: boolean } }).cmi?.liveMode)
          : current.cmi.liveMode;
        const rawGateway = input.cmi.gatewayUrl;
        const cmiGateway =
          rawGateway && rawGateway !== CMI_LIVE_GATEWAY && rawGateway !== CMI_TEST_GATEWAY
            ? rawGateway
            : cmiLive
              ? CMI_LIVE_GATEWAY
              : CMI_TEST_GATEWAY;

        const nextSecret = keep(input.stripe.secretKey, current.stripe.secretKey);
        const next: BillingConfig = {
          active: input.active,
          stripe: {
            secretKey: nextSecret,
            publishableKey: keep(input.stripe.publishableKey, current.stripe.publishableKey),
            webhookSecret: keep(input.stripe.webhookSecret, current.stripe.webhookSecret),
            currency: input.stripe.currency || current.stripe.currency || "mad",
            liveMode: nextSecret ? !nextSecret.startsWith("sk_test_") : input.stripe.liveMode,
          },
          cmi: {
            merchantId: keep(input.cmi.merchantId, current.cmi.merchantId),
            storeKey: keep(input.cmi.storeKey, current.cmi.storeKey),
            gatewayUrl: cmiGateway,
            shopUrl: input.cmi.shopUrl || `${origin}/paiement`,
            liveMode: cmiLive,
          },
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
        if (body.clearStripeKey === true) next.stripe.secretKey = "";
        if (body.clearCmiKey === true) next.cmi.storeKey = "";
        if (body.clearLemonKey === true) next.lemonsqueezy.apiKey = "";
        if (body.clearPaddleKey === true) next.paddle.apiKey = "";
        await saveBilling(next);
        return Response.json({ ok: true, billing: maskBilling(next) });
      }
      case "stripe-test": {
        const candidateKey = typeof body.secretKey === "string" && body.secretKey && !body.secretKey.includes("…") ? body.secretKey.trim() : current.stripe.secretKey;
        if (!candidateKey) return Response.json({ error: "Enregistrez d'abord votre clé secrète Stripe (sk_live_… ou sk_test_…)." }, { status: 400 });
        const info = await stripeTestConnection(candidateKey);
        return Response.json({ ok: true, stripeAccount: info });
      }
      case "stripe-webhook": {
        if (!current.stripe.secretKey) return Response.json({ error: "Enregistrez d'abord la clé secrète Stripe." }, { status: 400 });
        const wh = await stripeCreateWebhookEndpoint(current.stripe.secretKey, webhookUrls(origin).stripe);
        const next: BillingConfig = {
          ...current,
          stripe: { ...current.stripe, webhookSecret: wh.secret },
        };
        await saveBilling(next);
        return Response.json({ ok: true, webhookId: wh.id, billing: maskBilling(next) });
      }
      case "cmi-test": {
        const merchantId = typeof body.merchantId === "string" && body.merchantId ? body.merchantId.trim() : current.cmi.merchantId;
        const storeKey = typeof body.storeKey === "string" && body.storeKey && !body.storeKey.includes("…") ? body.storeKey.trim() : current.cmi.storeKey;
        const test = cmiSelfTest(merchantId, storeKey);
        return Response.json({ ok: true, cmiTest: test });
      }
      case "simulate-activation": {
        /* Permet au propriétaire de tester tout le cycle réel : BDD -> jetons -> plan actif -> facture TTC */
        const itemId = typeof body.item === "string" ? body.item.trim() : "atelier";
        const months = Math.max(1, Number(body.months || 1) || 1);
        const targetEmail = typeof body.email === "string" && body.email.trim() ? body.email.trim() : admin.email;
        const companyName = typeof body.companyName === "string" && body.companyName.trim() ? body.companyName.trim() : admin.name || "Test Entreprise SARL";
        const pricing = await getPricing();
        const computed = computeOrder(itemId, months, pricing) ?? computeOrder("atelier", 1, pricing)!;
        const activation = await activatePaidOrder({
          paymentId: `sim_${Date.now()}_${randomBytes(3).toString("hex")}`,
          provider: "admin",
          userId: targetEmail.toLowerCase() === admin.email.toLowerCase() ? admin.id : null,
          email: targetEmail,
          companyName,
          itemId: computed.itemId,
          kind: computed.kind,
          months: computed.months,
          tokens: computed.totalTokens,
          amountCents: Math.round(computed.totalMad * 100),
          currency: "MAD",
          amountMad: computed.totalMad,
        });
        return Response.json({ ok: true, activation });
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
