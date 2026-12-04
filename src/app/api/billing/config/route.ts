import { isAdmin, userFromRequest } from "@/auth/current";
import { publicUser } from "@/auth/users";
import { providerProductId } from "@/billing/core";
import { ENTERPRISE_PLANS } from "@/billing/enterprise-plans";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const [billing, pricing, user] = await Promise.all([
    getBilling(),
    getPricing(),
    userFromRequest(request).catch(() => null),
  ]);

  const stripeReady = Boolean(billing.stripe.secretKey);
  const cmiReady = Boolean(billing.cmi.merchantId && billing.cmi.storeKey);
  const lsReady = Boolean(billing.lemonsqueezy.apiKey && billing.lemonsqueezy.storeId);
  const paddleReady = Boolean(billing.paddle.apiKey && billing.paddle.clientToken);

  const checkItemReady = (itemId: string): boolean => {
    if (stripeReady || cmiReady) return true;
    if (billing.active === "lemonsqueezy" && lsReady) return Boolean(providerProductId(billing, "lemonsqueezy", itemId));
    if (billing.active === "paddle" && paddleReady) return Boolean(providerProductId(billing, "paddle", itemId));
    return false;
  };

  let active = billing.active;
  if (active === "none") {
    if (stripeReady && cmiReady) active = "both";
    else if (stripeReady) active = "stripe";
    else if (cmiReady) active = "cmi";
  }

  return Response.json(
    {
      active,
      gateways: {
        stripe: {
          ready: stripeReady,
          liveMode: billing.stripe.liveMode,
          currency: billing.stripe.currency,
          publishableKey: billing.stripe.publishableKey || null,
          webhookConfigured: Boolean(billing.stripe.webhookSecret),
        },
        cmi: {
          ready: cmiReady,
          liveMode: billing.cmi.liveMode,
          gatewayUrl: billing.cmi.gatewayUrl,
        },
        lemonsqueezy: { ready: lsReady },
        paddle: { ready: paddleReady },
      },
      paddle: paddleReady ? { clientToken: billing.paddle.clientToken, sandbox: billing.paddle.sandbox } : null,
      enterprisePlans: ENTERPRISE_PLANS.map((p) => ({ ...p, ready: stripeReady || cmiReady })),
      packs: pricing.packs.map((pack) => ({ ...pack, ready: checkItemReady(pack.id) })),
      plans: pricing.plans.map((plan) => ({ ...plan, ready: checkItemReady(plan.id) })),
      costs: pricing.costs,
      signupBonus: pricing.signupBonus,
      me: user ? publicUser(user) : null,
      isAdmin: user ? isAdmin(user) : false,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
