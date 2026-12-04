import { userFromRequest } from "@/auth/current";
import { readJson } from "@/auth/respond";
import { emailProblem, normalizeEmail } from "@/auth/users";
import { cmiBuildCheckoutForm } from "@/billing/cmi";
import { providerProductId } from "@/billing/core";
import { computeOrder } from "@/billing/enterprise-plans";
import { lsCheckout } from "@/billing/lemonsqueezy";
import { paddleCreateTransaction } from "@/billing/paddle";
import { stripeCreateCheckoutSession } from "@/billing/stripe";
import { getBilling, getPricing } from "@/db/settings";
import { SITE_URL } from "@/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

function publicOrigin(request: Request): string {
  const origin = new URL(request.url).origin;
  return /^http:\/\/(127\.|localhost)/.test(origin) ? SITE_URL : origin;
}

export async function POST(request: Request) {
  const [billing, pricing, user, body] = await Promise.all([
    getBilling(),
    getPricing(),
    userFromRequest(request).catch(() => null),
    readJson(request),
  ]);

  const itemId = typeof body.item === "string" ? body.item.trim() : "";
  const months = typeof body.months === "number" || typeof body.months === "string" ? Number(body.months) || 1 : 1;
  const requestedProvider = typeof body.provider === "string" ? body.provider.trim().toLowerCase() : "";
  const typedEmail = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const companyName = typeof body.companyName === "string" ? body.companyName.trim().slice(0, 80) : "";

  const order = computeOrder(itemId, months, pricing);
  if (!order) {
    return Response.json({ error: "Offre ou pack introuvable." }, { status: 400 });
  }

  const customerEmail = user?.email || typedEmail;
  if (!customerEmail || emailProblem(customerEmail)) {
    return Response.json(
      { error: "Veuillez saisir une adresse e-mail professionnelle valide (ou vous connecter) pour activer automatiquement votre compte." },
      { status: 400 },
    );
  }

  const stripeReady = Boolean(billing.stripe.secretKey);
  const cmiReady = Boolean(billing.cmi.merchantId && billing.cmi.storeKey);

  let provider = requestedProvider;
  if (!provider) {
    if (billing.active === "stripe" || (billing.active === "both" && stripeReady)) provider = "stripe";
    else if (billing.active === "cmi" && cmiReady) provider = "cmi";
    else if (stripeReady) provider = "stripe";
    else if (cmiReady) provider = "cmi";
    else provider = billing.active;
  }

  const origin = publicOrigin(request);

  try {
    if (provider === "stripe") {
      if (!stripeReady) {
        return Response.json(
          { error: "Clé Stripe Live (STRIPE_SECRET_KEY) non configurée. Ajoutez-la dans le panneau Propriétaire sur /paiement ou /admin." },
          { status: 400 },
        );
      }
      const currency = billing.stripe.currency || "mad";
      const amountMajor = currency === "eur" ? order.totalEur : currency === "usd" ? order.totalUsd : order.totalMad;
      const unitAmountCents = Math.round(amountMajor * 100);

      const session = await stripeCreateCheckoutSession({
        secretKey: billing.stripe.secretKey,
        currency,
        unitAmountCents,
        productName: `${order.name}${order.months > 1 ? ` (${order.months} mois)` : ""}`,
        description: `${order.totalTokens.toLocaleString("fr-MA")} jetons IA · Activation immédiate du compte`,
        recurringMonths: order.kind === "plan" ? order.months : null,
        customerEmail,
        userId: user?.id,
        companyName: companyName || user?.name || "",
        itemId: order.itemId,
        kind: order.kind,
        months: order.months,
        tokens: order.totalTokens,
        amountMad: order.totalMad,
        successUrl: `${origin}/paiement?provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/paiement?status=cancelled&item=${encodeURIComponent(order.itemId)}`,
      });

      return Response.json({
        ok: true,
        provider: "stripe",
        sessionId: session.sessionId,
        url: session.url,
      });
    }

    if (provider === "cmi") {
      if (!cmiReady) {
        return Response.json(
          { error: "Clés CMI Maroc (CMI_MERCHANT_ID + CMI_STORE_KEY) non configurées. Ajoutez-les dans le panneau Propriétaire sur /paiement ou /admin." },
          { status: 400 },
        );
      }
      const cmiForm = cmiBuildCheckoutForm({
        merchantId: billing.cmi.merchantId,
        storeKey: billing.cmi.storeKey,
        gatewayUrl: billing.cmi.gatewayUrl,
        amountMad: order.totalMad,
        email: customerEmail,
        customerName: user?.name || companyName || customerEmail.split("@")[0] || "Client",
        companyName: companyName || user?.name || "",
        userId: user?.id,
        itemId: order.itemId,
        kind: order.kind,
        months: order.months,
        tokens: order.totalTokens,
        origin,
      });

      return Response.json({
        ok: true,
        provider: "cmi",
        orderId: cmiForm.orderId,
        gatewayUrl: cmiForm.gatewayUrl,
        fields: cmiForm.fields,
      });
    }

    if (provider === "lemonsqueezy") {
      const variantId = providerProductId(billing, "lemonsqueezy", order.itemId);
      if (!billing.lemonsqueezy.apiKey || !billing.lemonsqueezy.storeId || !variantId) {
        return Response.json({ error: "Lemon Squeezy n'est pas configuré pour cette offre." }, { status: 400 });
      }
      const url = await lsCheckout({
        apiKey: billing.lemonsqueezy.apiKey,
        storeId: billing.lemonsqueezy.storeId,
        variantId,
        email: customerEmail,
        name: user?.name || companyName,
        custom: { user_id: user?.id || "", item_id: order.itemId },
        redirectUrl: `${origin}/billing?paid=${encodeURIComponent(order.itemId)}`,
        testMode: billing.lemonsqueezy.testMode,
      });
      return Response.json({ ok: true, provider: "lemonsqueezy", url });
    }

    if (provider === "paddle") {
      const priceId = providerProductId(billing, "paddle", order.itemId);
      if (!billing.paddle.apiKey || !billing.paddle.clientToken || !priceId) {
        return Response.json({ error: "Paddle n'est pas configuré pour cette offre." }, { status: 400 });
      }
      const transactionId = await paddleCreateTransaction({
        apiKey: billing.paddle.apiKey,
        sandbox: billing.paddle.sandbox,
        priceId,
        custom: { user_id: user?.id || "", item_id: order.itemId },
        email: customerEmail,
      });
      return Response.json({
        ok: true,
        provider: "paddle",
        transactionId,
        clientToken: billing.paddle.clientToken,
        sandbox: billing.paddle.sandbox,
      });
    }

    return Response.json(
      { error: "Aucune passerelle de paiement active. Configurez vos clés Live Stripe ou CMI Maroc sur /paiement." },
      { status: 400 },
    );
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
