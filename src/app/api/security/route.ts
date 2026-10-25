import { unauthorized, userFromRequest } from "@/auth/current";
import { routeChatComplete } from "@/router/engine";
import { securityAudit, type SecurityAudit } from "@/security/audit";
import { auditText, buildReport } from "@/security/report";

/* /api/security — audit a site the user owns. Free: the checks are plain HTTP on the server and
   the one model call (optional) goes through the router's free chain. Rate-limited per account so
   the audit stays a polite visitor, and it refuses private hosts before it opens anything. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 15;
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

const BRIEF = `You are the reporting phase of a security audit. You are given findings that were
already observed by opening the site — response headers, cookies, TLS, CORS, exposed files, the
served HTML. You did not run the checks and you may not invent new ones.

Write, in the user's language (Darija in Latin letters if they wrote that way):
1. three sentences at most: what state the site is in, and what to fix first;
2. an ordered list of the fixes that matter, worst first, each one sentence, each tied to a
   finding id that is in the list;
3. one line naming what this audit did NOT cover (authentication logic, business rules, injected
   payload testing, dependencies) and that it is not a penetration test.

Never claim a finding that is not in the list. Never say the site is safe — say which checks came
back clean. No headers, no bold, no marketing.`;

function advisoryPrompt(audit: SecurityAudit): string {
  const findings = audit.findings.slice(0, 14).map((finding) => `[${finding.id}] ${finding.severity.toUpperCase()} ${finding.title} — ${finding.evidence} — fix: ${finding.fix}`);
  return [
    `Site: ${audit.finalUrl} · HTTP ${audit.status} · grade ${audit.grade} (${audit.score}/100)`,
    `Findings:\n${findings.join("\n") || "none"}`,
    `Checks that passed: ${audit.passed.map((item) => item.id).join(", ") || "none"}`,
    `Exposed paths: ${audit.probes.filter((probe) => probe.verdict === "exposed").map((probe) => probe.path).join(", ") || "none"}`,
  ].join("\n\n");
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "That is a lot of audits in ten minutes — wait a moment and run it again." }, { status: 429 });

  let body: { url?: unknown; ai?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const withAi = body.ai !== false;

  const result = await securityAudit({ url });
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });

  const report = buildReport(result, new Date().toISOString());
  let advice: { text: string; model: string } | null = null;
  if (withAi) {
    try {
      const completion = await routeChatComplete("auto", [
        { role: "system", content: BRIEF },
        { role: "user", content: advisoryPrompt(result) },
      ], { temperature: 0.3, maxTokens: 700, signal: AbortSignal.timeout(45_000) });
      advice = { text: completion.content.trim().slice(0, 4_000), model: completion.model };
    } catch (error) {
      advice = { text: `The model pass did not answer (${error instanceof Error ? error.message.slice(0, 80) : "unknown"}). The findings above are still the audit.`, model: "none" };
    }
  }

  return Response.json({
    ...report.audit,
    markdown: report.markdown,
    json: report.json,
    problems: report.problems,
    verified: report.ok,
    advice,
    text: auditText(report),
  });
}
