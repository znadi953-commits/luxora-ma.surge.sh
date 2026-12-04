import { NextResponse } from "next/server";

import { activatePaidOrder } from "@/billing/activate";
import { cmiVerifyCallback } from "@/billing/cmi";
import { computeOrder } from "@/billing/enterprise-plans";
import { getBilling, getPricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleReturn(request: Request) {
  const url = new URL(request.url);
  const outcome = url.searchParams.get("outcome") || "fail";
  const paramsObj: Record<string, string> = {};

  for (const [k, v] of url.searchParams.entries()) {
    if (k !== "outcome") paramsObj[k] = v;
  }

  if (request.method === "POST") {
    const raw = await request.text().catch(() => "");
    for (const [k, v] of new URLSearchParams(raw).entries()) {
      paramsObj[k] = v;
    }
  }

  const target = new URL("/paiement", url.origin);
  target.searchParams.set("provider", "cmi");

  if (outcome !== "ok") {
    target.searchParams.set("status", "failed");
    if (paramsObj.ErrMsg) target.searchParams.set("reason", paramsObj.ErrMsg.slice(0, 140));
    return NextResponse.redirect(target, { status: 303 });
  }

  const [billing, pricing] = await Promise.all([getBilling(), getPricing()]);
  if (billing.cmi.storeKey) {
    const verified = cmiVerifyCallback(paramsObj, billing.cmi.storeKey);
    if (verified.approved) {
      const computed = computeOrder(verified.itemId, verified.months, pricing);
      const activation = await activatePaidOrder({
        paymentId: `cmi_${verified.orderId || verified.transId}`,
        provider: "cmi",
        userId: verified.userId || null,
        email: verified.email || null,
        companyName: verified.companyName || null,
        itemId: verified.itemId,
        kind: verified.kind,
        months: verified.months,
        tokens: verified.tokens || computed?.totalTokens || 50_000,
        amountCents: Math.round((verified.amountMad || computed?.totalMad || 199) * 100),
        currency: "MAD",
        amountMad: verified.amountMad || computed?.totalMad || 199,
        customerId: verified.email || null,
        subscriptionId: verified.orderId || null,
      }).catch(() => null);

      if (activation) {
        target.searchParams.set("status", "success");
        target.searchParams.set("invoice", activation.invoice.invoiceNumber);
        target.searchParams.set("plan", activation.plan);
        target.searchParams.set("tokens", String(activation.invoice.tokensCredited));
        return NextResponse.redirect(target, { status: 303 });
      }
    }
  }

  target.searchParams.set("status", "failed");
  target.searchParams.set("reason", "Signature CMI non validée ou transaction refusée.");
  return NextResponse.redirect(target, { status: 303 });
}

export async function POST(request: Request) {
  return handleReturn(request);
}

export async function GET(request: Request) {
  return handleReturn(request);
}
