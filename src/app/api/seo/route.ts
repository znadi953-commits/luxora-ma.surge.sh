import { unauthorized, userFromRequest } from "@/auth/current";
import { seoAudit } from "@/seo/audit";

/* /api/seo — the audit of one page. Free: it crawls the page the user owns and asks two public
   suggestion feeds, so there is no model and no key behind it. Rate-limited per account so the
   site stays a polite crawler. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  return true;
}

async function audit(body: Record<string, unknown>) {
  const url = typeof body.url === "string" ? body.url.trim().slice(0, 300) : "";
  if (!url) return Response.json({ error: "Give the address of the page (for example mariasnack.ma)." }, { status: 400 });
  const result = await seoAudit({ url, keywords: body.keywords !== false });
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
  return Response.json(result);
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "20 audits every 10 minutes is the limit — the page you audit is a real site." }, { status: 429 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return audit(body);
}

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "20 audits every 10 minutes is the limit." }, { status: 429 });
  const params = new URL(request.url).searchParams;
  return audit({ url: params.get("url") ?? params.get("q") ?? "", keywords: params.get("keywords") !== "0" });
}
