import { dbConfigured, query } from "@/db";

/* A health check the uptime workflow can call: is the app up, and can it reach the database?
   Public on purpose (it says nothing about users), always JSON, 200 when everything answers
   and 503 when something does not — so an alert fires for a real problem, not a slow page. */

export const dynamic = "force-dynamic";
export const maxDuration = 20;

export async function GET() {
  const started = Date.now();
  const checks: { name: string; ok: boolean; ms: number; detail?: string }[] = [];

  const appStarted = Date.now();
  checks.push({ name: "app", ok: true, ms: Date.now() - appStarted });

  if (!dbConfigured()) {
    checks.push({ name: "database", ok: false, ms: 0, detail: "DATABASE_URL is not set" });
  } else {
    const dbStarted = Date.now();
    try {
      const rows = await query<{ ok: number }>("select 1 as ok");
      checks.push({ name: "database", ok: Array.isArray(rows) && rows.length > 0, ms: Date.now() - dbStarted });
    } catch (error) {
      checks.push({ name: "database", ok: false, ms: Date.now() - dbStarted, detail: error instanceof Error ? error.message.slice(0, 120) : "failed" });
    }
  }

  const authStarted = Date.now();
  const secretOk = Boolean(process.env.AUTH_SECRET?.trim() || process.env.ROUTER_SECRET?.trim());
  checks.push({
    name: "session-secret",
    ok: secretOk,
    ms: Date.now() - authStarted,
    ...(secretOk ? {} : { detail: "AUTH_SECRET is not set" }),
  });

  const ok = checks.every((check) => check.ok);
  return Response.json(
    {
      ok,
      checks,
      ms: Date.now() - started,
      /* a CLI deploy has no commit: the deployment id is the honest answer, and "dev" only when
         neither exists — a health check that says "dev" in production is a health check that lies */
      version:
        process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
        process.env.VERCEL_DEPLOYMENT_ID ||
        "dev",
      at: new Date().toISOString(),
    },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
