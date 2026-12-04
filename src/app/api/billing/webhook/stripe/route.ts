import { activatePaidOrder } from "@/billing/activate";
import { findBillingUser, markRefunded, setPlan } from "@/billing/core";
import { computeOrder } from "@/billing/enterprise-plans";
import { stripeVerifyWebhook, type StripeSessionObject } from "@/billing/stripe";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);

  if (!billing.stripe.webhookSecret) {
    return Response.json({ error: "STRIPE_WEBHOOK_SECRET non configuré." }, { status: 400 });
  }
  if (!stripeVerifyWebhook(rawBody, signature, billing.stripe.webhookSecret)) {
    return Response.json({ error: "Signature Stripe invalide." }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    id: string;
    type: string;
    data?: { object?: Record<string, unknown> };
  };
  const obj = (event.data?.object ?? {}) as Record<string, unknown>;

  try {
    if (event.type === "checkout.session.completed") {
      const session = obj as unknown as StripeSessionObject;
      const paid = session.payment_status === "paid" || session.payment_status === "no_payment_required";
      if (paid) {
        const meta = session.metadata ?? {};
        const itemId = meta.item_id || "atelier";
        const months = Math.max(1, Number(meta.months || 1) || 1);
        const computed = computeOrder(itemId, months, pricing);
        const tokens = Number(meta.tokens || computed?.totalTokens || 50_000);
        const amountMad = Number(meta.amount_mad || computed?.totalMad || (session.amount_total ?? 0) / 100);

        await activatePaidOrder({
          paymentId: `stripe_${session.id}`,
          provider: "stripe",
          userId: session.client_reference_id || meta.user_id || null,
          email: session.customer_details?.email || session.customer_email || meta.email || null,
          companyName: meta.company_name || session.customer_details?.name || null,
          itemId,
          kind: meta.kind === "pack" ? "pack" : "plan",
          months,
          tokens,
          amountCents: session.amount_total ?? Math.round(amountMad * 100),
          currency: String(session.currency || "mad").toUpperCase(),
          amountMad,
          customerId: typeof session.customer === "string" ? session.customer : null,
          subscriptionId: typeof session.subscription === "string" ? session.subscription : null,
        });
      }
    } else if (event.type === "invoice.paid") {
      /* Monthly recurring renewal beyond initial checkout */
      const billingReason = String(obj.billing_reason ?? "");
      if (billingReason === "subscription_cycle") {
        const subscriptionId = typeof obj.subscription === "string" ? obj.subscription : null;
        const customerId = typeof obj.customer === "string" ? obj.customer : null;
        const customerEmail = typeof obj.customer_email === "string" ? obj.customer_email : null;
        const user = await findBillingUser({ subscriptionId, customerId, email: customerEmail });
        if (user) {
          const itemId = user.plan && user.plan !== "free" ? user.plan : "atelier";
          const computed = computeOrder(itemId, 1, pricing);
          await activatePaidOrder({
            paymentId: `stripe_inv_${String(obj.id)}`,
            provider: "stripe",
            userId: user.id,
            email: user.email,
            itemId,
            kind: "plan",
            months: 1,
            tokens: computed?.totalTokens || 50_000,
            amountCents: Number(obj.amount_paid ?? 0),
            currency: String(obj.currency ?? "mad").toUpperCase(),
            amountMad: computed?.totalMad || Number(obj.amount_paid ?? 0) / 100,
            customerId,
            subscriptionId,
          });
        }
      }
    } else if (event.type === "customer.subscription.deleted") {
      const subscriptionId = typeof obj.id === "string" ? obj.id : null;
      const customerId = typeof obj.customer === "string" ? obj.customer : null;
      const user = await findBillingUser({ subscriptionId, customerId });
      if (user) {
        await setPlan(user.id, { status: "cancelled" });
      }
    } else if (event.type === "charge.refunded") {
      /* Subscription-renewal charges carry their invoice id (`stripe_inv_<id>` matches what
         `invoice.paid` recorded). One-time pack purchases carry no invoice id, so the payment-intent
         fallback keeps the legacy key; if neither matches, markRefunded no-ops safely. */
      const invoice = typeof obj.invoice === "string" ? obj.invoice : null;
      const paymentIntent = typeof obj.payment_intent === "string" ? obj.payment_intent : (typeof obj.id === "string" ? obj.id : "");
      if (invoice) await markRefunded(`stripe_inv_${invoice}`).catch(() => null);
      else if (paymentIntent) await markRefunded(`stripe_${paymentIntent}`).catch(() => null);
    }

    return Response.json({ received: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
