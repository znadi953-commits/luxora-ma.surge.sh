import { NextResponse } from "next/server";

import { createClient, PLAN_QUOTAS } from "@/security/sentinel-keys";

function corsJson(body: unknown, init?: { status?: number }) {
  const r = NextResponse.json(body, init);
  r.headers.set("Access-Control-Allow-Origin", "*");
  r.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  r.headers.set("Access-Control-Allow-Headers", "content-type, x-api-key, authorization");
  return r;
}


/* POST /api/sentinel/clients — تسجيل عميل جديد في خدمة SENTINEL.
 * كيرجع المفتاح الكامل مرة وحدة (في DB غير الـ hash ديالو).
 * التسجيل كيخلق حساب « في الانتظار » : التفعيل التجاري (الدفع) عند
 * التواصل بحال باقي خدمات الاستوديو — المفتاح خدام للتجربة فورًا
 * داخل حصته الشهرية. */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { name?: string; email?: string; site?: string; plan?: string; website?: string }
    | null;
  if (!body?.name?.trim() || !body?.email?.includes("@") || !body?.site?.trim()) {
    return corsJson({ error: "الاسم + إيميل صحيح + موقعك ضروريين." }, { status: 400 });
  }
  if (body.website) return corsJson({ error: "Spam detected." }, { status: 400 }); // honeypot

  const created = await createClient({
    name: body.name.trim(),
    email: body.email.trim(),
    site: body.site.trim(),
    plan: String(body.plan ?? "site"),
  });
  if (!created) return corsJson({ error: "قاعدة البيانات غير مهيأة — حاول لاحقًا." }, { status: 503 });

  const plan = PLAN_QUOTAS[created.client.plan];
  return corsJson({
    ok: true,
    apiKey: created.apiKey, // ⚠️ مرة وحدة — العميل خاصو يخزنو
    client: { name: created.client.name, site: created.client.site, plan: created.client.plan, prefix: created.client.key_prefix },
    quota: plan?.quota ?? 0,
    priceMAD: plan?.price ?? 0,
    note: "خزن هاد المفتاح دابا — ما غاديش يبان مرة أخرى. التفعيل التجاري عند التواصل مع الاستوديو.",
  });
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, authorization",
};
export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
