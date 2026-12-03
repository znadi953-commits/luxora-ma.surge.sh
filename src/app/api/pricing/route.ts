import { NextResponse } from "next/server";

import { PLANS, proforma, paymentReadiness, quote } from "@/router/billing";

/* M5 — API publique des tarifs : catalogue, devis, proforma. Séparée de
   /api/billing (compte client, protégée). Aucun encaissement tant que CMI
   n'est pas configuré par le propriétaire. */
export async function GET() {
  return NextResponse.json({ plans: PLANS, payment: paymentReadiness() });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { plan?: string; months?: number; client?: string; action?: string };
  const plan = body.plan ?? "atelier";
  const months = Number(body.months ?? 1);
  if (body.action === "proforma") {
    const doc = proforma(plan, months, body.client ?? "");
    return doc ? NextResponse.json(doc) : NextResponse.json({ error: "plan inconnu" }, { status: 400 });
  }
  const q = quote(plan, months);
  return q ? NextResponse.json(q) : NextResponse.json({ error: "plan inconnu" }, { status: 400 });
}
