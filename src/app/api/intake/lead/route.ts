/* POST /api/intake/lead — formulaire public « عندك مشروع؟ » de la landing.
 * Garde propre à la route (elle est publique dans le proxy) : honeypot,
 * rate limit par IP, validation stricte, aucun compte requis. La
 * notification Telegram part au propriétaire ; aucun envoi au client. */

import { createInboundLead, notifyOwnerNewLead } from "@/leads/inbound";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LIMIT = new Map<string, { n: number; reset: number }>();
function allowed(ip: string): boolean {
  const now = Date.now();
  const entry = LIMIT.get(ip);
  if (!entry || entry.reset < now) {
    LIMIT.set(ip, { n: 1, reset: now + 600_000 });
    if (LIMIT.size > 5000) for (const [k, v] of LIMIT) if (v.reset < now) LIMIT.delete(k);
    return true;
  }
  if (entry.n >= 5) return false;
  entry.n += 1;
  return true;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!allowed(ip)) return Response.json({ error: "Trop d'envois — réessayez dans quelques minutes." }, { status: 429 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  /* honeypot : un humain ne remplit jamais ce champ caché */
  if (clean(body.company_site, 200)) return Response.json({ ok: true });
  const name = clean(body.name, 80);
  const contact = clean(body.contact, 120);
  const service = clean(body.service, 80);
  const message = clean(body.message, 1200);
  if (name.length < 2) return Response.json({ error: "الاسم مطلوب" }, { status: 400 });
  if (!/(0[5-7]\d{8}|\+212[\s-]?\d{9}|[^\s@]+@[^\s@]+\.[^\s@]{2,})/.test(contact)) {
    return Response.json({ error: "خلّي رقم هاتف مغربي أو إيميل صحيح باش نرجعو ليك" }, { status: 400 });
  }
  if (message.length < 5) return Response.json({ error: "كتب جملة على الأقل على مشروعك" }, { status: 400 });
  try {
    const lead = await createInboundLead({ name, contact, service, message, source: "landing" });
    await notifyOwnerNewLead(lead).catch(() => undefined);
    return Response.json({ ok: true, band: lead.band });
  } catch {
    return Response.json({ error: "وقع مشكل — عاود المحاولة" }, { status: 500 });
  }
}
