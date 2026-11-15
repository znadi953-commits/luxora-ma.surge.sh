import { requireAdmin } from "@/auth/guard";
import { readJson } from "@/auth/respond";
import { DEFAULT_PRICING } from "@/billing/catalog";
import { getPricing, savePricing } from "@/db/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  return Response.json({ pricing: await getPricing(), defaults: DEFAULT_PRICING });
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);
  const pricing = await savePricing(body.reset === true ? DEFAULT_PRICING : body.pricing);
  return Response.json({ ok: true, pricing });
}
