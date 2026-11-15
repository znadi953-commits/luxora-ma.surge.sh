import { CODES, codeSelftest } from "@/agent/codes";

/* The codebook, served so the site's own menu, a phone client and this audit read ONE list.
 *
 * ?selftest=1 runs the deterministic checks in src/agent/codes.ts — the parser, the rule of every code,
 * the two steps that must really change an answer — and returns them per code. No model is called, so
 * a failure here is a real failure, not a matter of taste. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const selftest = url.searchParams.get("selftest");
  const full = url.searchParams.get("full") === "1";
  const codes = CODES.map((code) => ({
    id: code.id,
    label: code.label,
    line: code.line,
    badge: code.badge,
    tone: code.tone,
    first: code.first ?? null,
    effect: code.effect ?? null,
    ...(full ? { rule: code.rule } : {}),
  }));
  const checks = selftest === "1" || selftest === "true" ? codeSelftest() : undefined;
  return Response.json(
    {
      ok: checks ? checks.every((check) => check.ok) : true,
      count: codes.length,
      codes,
      ...(checks ? { selftest: checks, passed: checks.filter((check) => check.ok).length, total: checks.length } : {}),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
