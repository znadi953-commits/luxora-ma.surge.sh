import { requireUser } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { catalogItem, providerProductId } from "@/billing/core";
import { lsCheckout } from "@/billing/lemonsqueezy";
import { paddleCreateTransaction } from "@/billing/paddle";
import { getBilling, getPricing } from "@/db/settings";
import { SITE_URL } from "@/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Starts a payment for a token pack or a monthly plan with the provider the admin turned on.
   Lemon Squeezy: a hosted checkout link. Paddle: a transaction the page opens in Paddle's overlay. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const body = await readJson(request);
  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);
  const item = catalogItem(pricing, String(body.item ?? ""));
  if (!item) return Response.json({ error: "Unknown pack or plan." }, { status: 400 });
  if (billing.active === "none") return Response.json({ error: "Payments are not switched on yet — the site admin is setting them up." }, { status: 503 });
  const productId = providerProductId(billing, billing.active, item.item.id);
  if (!productId) return Response.json({ error: `${item.item.name} is not on sale yet (no product linked in the admin page).` }, { status: 503 });
  const custom = { user_id: user.id, item: item.item.id };
  const origin = new URL(request.url).origin.startsWith("http://127.") ? SITE_URL : new URL(request.url).origin;
  try {
    if (billing.active === "lemonsqueezy") {
      const url = await lsCheckout({
        apiKey: billing.lemonsqueezy.apiKey,
        storeId: billing.lemonsqueezy.storeId,
        variantId: productId,
        email: user.email,
        name: user.name,
        custom,
        redirectUrl: `${origin}/billing?paid=${encodeURIComponent(item.item.id)}`,
        testMode: billing.lemonsqueezy.testMode,
      });
      return Response.json({ provider: "lemonsqueezy", url });
    }
    const transactionId = await paddleCreateTransaction({ apiKey: billing.paddle.apiKey, sandbox: billing.paddle.sandbox, priceId: productId, custom, email: user.email });
    return Response.json({ provider: "paddle", transactionId, clientToken: billing.paddle.clientToken, sandbox: billing.paddle.sandbox, email: user.email });
  } catch (error) {
    console.warn("[billing] checkout failed", error);
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
