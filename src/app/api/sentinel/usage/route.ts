import { NextResponse } from "next/server";

import { clientByKey, PLAN_QUOTAS, usageStats } from "@/security/sentinel-keys";

function corsJson(body: unknown, init?: { status?: number }) {
  const r = NextResponse.json(body, init);
  r.headers.set("Access-Control-Allow-Origin", "*");
  r.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  r.headers.set("Access-Control-Allow-Headers", "content-type, x-api-key, authorization");
  return r;
}


/* GET /api/sentinel/usage — لوحة العميل : كيبعث مفتاحه في الهيدر
 * (x-api-key) وكياخذ معلومات حسابه واستعماله وآخر الفحوصات. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const key = request.headers.get("x-api-key") ?? "";
  const client = await clientByKey(key);
  if (!client) return corsJson({ error: "مفتاح غير صحيح." }, { status: 401 });
  const stats = await usageStats(client);
  return corsJson({
    client: { name: client.name, site: client.site, plan: client.plan, planLabel: PLAN_QUOTAS[client.plan]?.label, priceMAD: PLAN_QUOTAS[client.plan]?.price, prefix: client.key_prefix, active: client.active, since: client.created_at },
    usage: stats,
  });
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, authorization",
};
export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
