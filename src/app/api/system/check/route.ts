import { runSystemChecks } from "@/agentic-system/checks";

/* Public, deterministic system gate. It executes only synthetic fixtures and in-memory runs:
 * no model, network, account, prompt, document or production claim. Private telemetry stays behind
 * /obs and /runs; heavy/native production checks stay in their own deployment audits. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PER_MINUTE = 20;
const seen = new Map<string, { count: number; reset: number }>();

function allowed(address: string): boolean {
  const now = Date.now();
  const row = seen.get(address);
  if (!row || now > row.reset) {
    seen.set(address, { count: 1, reset: now + 60_000 });
    if (seen.size > 1000) for (const [key, value] of seen) if (value.reset < now) seen.delete(key);
    return true;
  }
  row.count += 1;
  return row.count <= PER_MINUTE;
}

export async function GET(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allowed(address)) return Response.json({ error: "Twenty system checks per minute." }, { status: 429 });
  const report = await runSystemChecks();
  return Response.json(report, {
    status: report.ok ? 200 : 503,
    headers: { "cache-control": "no-store", "x-zin-system-run": report.runId },
  });
}
