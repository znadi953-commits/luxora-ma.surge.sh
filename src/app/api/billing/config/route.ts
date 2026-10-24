import { requireUser } from "@/auth/guard";
import { providerProductId } from "@/billing/core";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the Billing page can sell right now (and Paddle's public client token for its overlay). */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);
  const active = billing.active;
  const ready = (itemId: string) => active !== "none" && Boolean(providerProductId(billing, active, itemId)) && (active === "paddle" ? Boolean(billing.paddle.apiKey && billing.paddle.clientToken) : Boolean(billing.lemonsqueezy.apiKey && billing.lemonsqueezy.storeId));
  return Response.json(
    {
      active,
      paddle: active === "paddle" ? { clientToken: billing.paddle.clientToken, sandbox: billing.paddle.sandbox } : null,
      packs: pricing.packs.map((pack) => ({ ...pack, ready: ready(pack.id) })),
      plans: pricing.plans.map((plan) => ({ ...plan, ready: ready(plan.id) })),
      costs: pricing.costs,
      signupBonus: pricing.signupBonus,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
