import { activatePaidOrder } from "@/billing/activate";
import { computeOrder } from "@/billing/enterprise-plans";
import { stripeRetrieveSession } from "@/billing/stripe";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider") || "stripe";
  const sessionId = url.searchParams.get("session_id") || "";

  if (provider !== "stripe" || !sessionId) {
    return Response.json({ error: "Paramètres de vérification manquants." }, { status: 400 });
  }

  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);
  if (!billing.stripe.secretKey) {
    return Response.json({ error: "Clé Stripe non configurée." }, { status: 400 });
  }

  try {
    const session = await stripeRetrieveSession(billing.stripe.secretKey, sessionId);
    /* Only real money counts as paid: for async methods (SEPA, ACH) the session can be
       `complete` while `payment_status` is still `unpaid` — never activate then. */
    const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
    if (!paid) {
      return Response.json({
        ok: false,
        pending: true,
        status: session.payment_status || session.status,
        error: "Le paiement n'est pas encore confirmé par la banque.",
      });
    }

    const meta = session.metadata ?? {};
    const itemId = meta.item_id || "atelier";
    const months = Math.max(1, Number(meta.months || 1) || 1);
    const computed = computeOrder(itemId, months, pricing);
    const tokens = Number(meta.tokens || computed?.totalTokens || 50_000);
    const amountMad = Number(meta.amount_mad || computed?.totalMad || (session.amount_total ?? 0) / 100);
    const email = session.customer_details?.email || session.customer_email || meta.email || "";
    const userId = session.client_reference_id || meta.user_id || "";
    const companyName = meta.company_name || session.customer_details?.name || "";

    const activation = await activatePaidOrder({
      paymentId: `stripe_${session.id}`,
      provider: "stripe",
      userId: userId || null,
      email: email || null,
      companyName: companyName || null,
      itemId,
      kind: meta.kind === "pack" ? "pack" : "plan",
      months,
      tokens,
      amountCents: session.amount_total ?? Math.round(amountMad * 100),
      currency: (session.currency || "mad").toUpperCase(),
      amountMad,
      customerId: typeof session.customer === "string" ? session.customer : null,
      subscriptionId: typeof session.subscription === "string" ? session.subscription : null,
    });

    return Response.json({ ok: true, activation }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
