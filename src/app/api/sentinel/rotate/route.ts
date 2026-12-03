import { NextResponse } from "next/server";

import { clientByKey, rotateKey } from "@/security/sentinel-keys";

function corsJson(body: unknown, init?: { status?: number }) {
  const r = NextResponse.json(body, init);
  r.headers.set("Access-Control-Allow-Origin", "*");
  r.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  r.headers.set("Access-Control-Allow-Headers", "content-type, x-api-key, authorization");
  return r;
}


/* POST /api/sentinel/rotate — تدوير المفتاح : القديم كيموت فورًا،
 * والجديد كيبان مرة وحدة. الحماية عند التسرب. */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const key = request.headers.get("x-api-key") ?? "";
  const client = await clientByKey(key);
  if (!client) return corsJson({ error: "مفتاح غير صحيح." }, { status: 401 });
  const fresh = await rotateKey(client.id);
  if (!fresh) return corsJson({ error: "تعذر التدوير." }, { status: 500 });
  return corsJson({ ok: true, apiKey: fresh, note: "المفتاح القديم مات. خزن الجديد دابا — كيبان مرة وحدة." });
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, authorization",
};
export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
