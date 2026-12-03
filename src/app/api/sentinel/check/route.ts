import { NextResponse } from "next/server";

import { analyzeRequest, isHoneypot } from "@/security/sentinel";
import { clientByKey, logCheck, PLAN_QUOTAS, usageStats } from "@/security/sentinel-keys";
import { identifyTool, TOOL_SIGNATURES } from "@/security/tool-signatures";

function corsJson(body: unknown, init?: { status?: number }) {
  const r = NextResponse.json(body, init);
  r.headers.set("Access-Control-Allow-Origin", "*");
  r.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  r.headers.set("Access-Control-Allow-Headers", "content-type, x-api-key, authorization");
  return r;
}


/* وضع التجربة بلا مفتاح : محدود لكل IP (ذاكرة) باش ما يتعسفش عليه.
   العميل المسجل عندو حصته الشهرية حسب خطته، وكل فحص كيتسجل في لوحته. */
const demoHits = new Map<string, { n: number; day: string }>();
const DEMO_DAILY = 200;

/* /api/sentinel/check — SENTINEL كخدمة مستقلة : أي موقع/شركة تقدر تبعث
 * بيانات الطلب وتاخذ حكمًا فوريًا (allow / tarpit / block / decoy) قبل
 * ما تعالجو، بحال WAF API. GET كيرجع قاعدة معرفة الأدوات.
 *
 * حد صريح : هاد الـ endpoint كيحلل البيانات المبعوثة فقط (ما كيوقفش
 * الترافيك وحدو) — الحماية الكاملة كتحتاج ربطًا في خادم العميل
 * (snippet / reverse proxy)، وهو جزء خدمة التثبيت. */
export const dynamic = "force-dynamic";

export function GET() {
  return corsJson({
    service: "SENTINEL — defensive agent as a service",
    toolsKnown: TOOL_SIGNATURES.length,
    tools: TOOL_SIGNATURES.map((t) => ({ tool: t.tool, category: t.category, marker: t.marker ?? "" })),
    verdicts: ["allow", "tarpit (slow down)", "block", "decoy (honeypot)"],
    note: "Detection only on submitted metadata. No hack-back, ever.",
  });
}

export async function POST(request: Request) {
  const apiKey = request.headers.get("x-api-key") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const client = apiKey ? await clientByKey(apiKey) : null;
  if (apiKey && !client) return corsJson({ error: "Invalid API key", action: "allow" }, { status: 401 });
  if (client && !client.active) return corsJson({ error: "Account suspended — contact Luxora Studio", action: "allow" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as
    | { method?: string; path?: string; query?: string; userAgent?: string; ip?: string }
    | null;
  if (!body?.path) return corsJson({ error: "Send { method, path, query, userAgent, ip }" }, { status: 400 });

  if (client) {
    const stats = await usageStats(client);
    if (stats.monthUsed >= stats.quota) {
      return corsJson({ error: "Monthly quota exceeded", action: "allow", usage: { used: stats.monthUsed, quota: stats.quota } }, { status: 429 });
    }
  } else {
    const ipKey = String(body.ip ?? "demo");
    const today = new Date().toISOString().slice(0, 10);
    const rec = demoHits.get(ipKey);
    if (!rec || rec.day !== today) demoHits.set(ipKey, { n: 1, day: today });
    else if (rec.n >= DEMO_DAILY) return corsJson({ error: "Demo limit (200/day/IP) — register for an API key at /sentinel-register", action: "allow" }, { status: 429 });
    else rec.n += 1;
  }

  const path = String(body.path);
  const info = {
    method: String(body.method ?? "GET"),
    pathname: path,
    search: body.query ? (String(body.query).startsWith("?") ? String(body.query) : `?${body.query}`) : "",
    userAgent: String(body.userAgent ?? ""),
  };
  const threats = analyzeRequest(info);
  const tool = identifyTool(info.userAgent, `${path}${info.search}`);

  let action: "allow" | "tarpit" | "block" | "decoy" = "allow";
  if (isHoneypot(path)) action = "decoy";
  else if (threats.some((t) => t.severity === "high")) action = "block";
  else if (threats.length > 0) action = "tarpit";

  const score = threats.reduce((a, t) => a + t.score, 0);
  if (client) {
    await logCheck(client.id, { action, tool: tool?.tool ?? "", score, ip: String(body.ip ?? ""), path });
    const stats = await usageStats(client);
    return corsJson({
      action, threats, tool: tool ? { name: tool.tool, category: tool.category } : null, score,
      usage: { used: stats.monthUsed, quota: stats.quota, plan: PLAN_QUOTAS[client.plan]?.label ?? client.plan },
    });
  }
  return corsJson({
    action, threats, tool: tool ? { name: tool.tool, category: tool.category } : null, score,
    demo: true, note: "Demo mode — register at /sentinel-register for your own key, quota and dashboard.",
  });
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-api-key, authorization",
};
export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
