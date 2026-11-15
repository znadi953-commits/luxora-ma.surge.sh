import { currentUser } from "@/auth/current";
import { reviewDesign } from "@/quality/design-review";
import { scanSkill } from "@/quality/skill-scan";

/* Two checks that answer questions a model cannot be trusted to grade itself on.

   POST { action: "skill_scan",   text }        → is this instruction set safe to run?
   POST { action: "design_review", html | url } → what are the measurable design tells?

   Both are deterministic: no model, no key, no tokens spent, the same input always scores the
   same. Signed-in only, because fetching a URL is a request the site makes on the user's behalf. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY = 200_000;

async function fetchHtml(url: string): Promise<string> {
  const target = new URL(url);
  if (target.protocol !== "http:" && target.protocol !== "https:") throw new Error("Only http and https URLs");
  const response = await fetch(target, {
    headers: { "user-agent": "ZinDesignReview/1.0 (+https://luxora-studio-blush.vercel.app)" },
    redirect: "follow",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`That page answered ${response.status}`);
  const type = response.headers.get("content-type") ?? "";
  if (!/text\/html|application\/xhtml/i.test(type)) throw new Error(`That address is ${type || "not a page"}, not HTML`);
  const text = await response.text();
  return text.slice(0, MAX_BODY);
}

export async function POST(request: Request) {
  const user = await currentUser().catch(() => null);
  if (!user) return Response.json({ error: "Sign in to continue." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { action?: unknown; text?: unknown; html?: unknown; url?: unknown };
  const action = typeof body.action === "string" ? body.action : "";

  try {
    if (action === "skill_scan") {
      const text = typeof body.text === "string" ? body.text.slice(0, MAX_BODY) : "";
      if (text.trim().length < 20) return Response.json({ error: "Send the skill text (at least 20 characters)." }, { status: 400 });
      return Response.json(scanSkill(text));
    }

    if (action === "design_review") {
      const url = typeof body.url === "string" ? body.url.trim() : "";
      const html = typeof body.html === "string" ? body.html.slice(0, MAX_BODY) : url ? await fetchHtml(url) : "";
      if (html.trim().length < 40) return Response.json({ error: "Send HTML, or a URL to a page." }, { status: 400 });
      return Response.json({ ...reviewDesign(html), source: url || "html" });
    }

    return Response.json({ error: "Unknown action — use skill_scan or design_review." }, { status: 400 });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    return Response.json({ error: message }, { status: 400 });
  }
}
