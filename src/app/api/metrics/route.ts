import { requireAdmin } from "@/auth/guard";
import { agentTotals, runStoreFailures } from "@/agent/runs";
import { cacheStats } from "@/obs/cache";
import { metricsText } from "@/obs/exporter";
import { threatStats } from "@/gateway/taint";
import { boardFailures, leaderboard } from "@/router/leaderboard";

/* GET /api/metrics — the exporter (src/obs/exporter.ts).
 *
 * Text, not JSON: this is meant to be scraped by a monitor, not rendered by a browser. The numbers
 * are counts over the run table — no prompt, no answer, no address, no account id — so a monitor
 * that is allowed to read them learns how the studio is doing, not who used it.
 *
 * Who is allowed:
 *   METRICS_TOKEN set  → `Authorization: Bearer <token>`, and nothing else opens it. That is the
 *                        deployment case: a scraper, no session, no browser.
 *   not set            → an admin session. A dev server has no scraper, and a public counter
 *                        endpoint on a public host is a gift to anyone mapping the site.
 *
 * Refusing with 401/403 and a short line is deliberate: an exporter that answers everyone is an
 * information leak, and the diagram's own picture has IAM in front of the dashboards.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = process.env.METRICS_TOKEN?.trim();
  if (token) {
    const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (given !== token) return new Response("unauthorized\n", { status: 401, headers: { "content-type": "text/plain; charset=utf-8" } });
  } else {
    const admin = await requireAdmin(request).catch(() => null);
    if (!admin || admin instanceof Response) {
      return new Response("unauthorized — set METRICS_TOKEN, or sign in as an admin\n", {
        status: 401,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  }

  const totals = await agentTotals();
  const text = metricsText({
    runs: totals.runs,
    steps: totals.steps,
    failed: totals.failed,
    cost: totals.cost,
    judged: totals.judged,
    wrong: totals.wrong,
    tools: totals.tools,
    cache: cacheStats(),
    threats: threatStats(),
    storeFailures: runStoreFailures(),
    models: await leaderboard().catch(() => []),
    boardFailures: boardFailures(),
    at: new Date(),
  });
  return new Response(text, {
    headers: {
      "content-type": "text/plain; version=0.0.4; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
