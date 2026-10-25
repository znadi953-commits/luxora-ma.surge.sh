/* The report half: one audit becomes a machine-readable document and a readable one.

   The Cloudflare skill insists on the thing that makes an audit worth paying for: every finding
   has to be independently checkable. So before anything is printed, each finding is re-validated
   against the rule that produced it — an id, a severity, the evidence that was observed, a fix —
   and the score is recomputed from the severities instead of being trusted. A finding that fails
   validation is dropped and named in `problems`, never quietly printed. */

import { WEIGHT, type Finding, type SecurityAudit, type Severity } from "@/security/audit";

export type VerifiedReport = {
  ok: boolean;
  audit: SecurityAudit;
  problems: string[];
  markdown: string;
  json: {
    schema: "zin.security/1";
    target: string;
    finalUrl: string;
    auditedAt: string;
    grade: string;
    score: number;
    counts: Record<Severity, number>;
    findings: { id: string; title: string; severity: Severity; phase: string; evidence: string; fix: string; url?: string }[];
    passes: string[];
    probes: { path: string; status: number; verdict: string }[];
  };
};

const RULE = /^(transport|headers|session|exposure|client|cors|supply)\.[a-z0-9._:-]+$/i;
const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "info"];

/** Is this finding something we actually saw, or an impression? */
function soundness(finding: Finding): string | null {
  if (!RULE.test(finding.id)) return `${finding.id}: not a rule id`;
  if (!SEVERITIES.includes(finding.severity)) return `${finding.id}: unknown severity “${finding.severity}”`;
  if (!finding.title || finding.title.length < 8) return `${finding.id}: no title`;
  if (!finding.fix || finding.fix.length < 12) return `${finding.id}: no fix`;
  const evidence = finding.evidence ?? "";
  if (evidence.length < 6) return `${finding.id}: no evidence`;
  const observed = /HTTP \d{3}|:\s|→|\d+ of \d+|set-cookie|GET |final URL|valid_to|TLSv|served by \S+/i.test(evidence);
  if (!observed) return `${finding.id}: the evidence is not an observation (“${evidence.slice(0, 40)}”)`;
  if (!finding.verified) return `${finding.id}: not verified against a response`;
  return null;
}

export function buildReport(audit: SecurityAudit, auditedAt: string): VerifiedReport {
  const problems: string[] = [];
  const kept: Finding[] = [];
  for (const finding of audit.findings) {
    const problem = soundness(finding);
    if (problem) problems.push(problem);
    else kept.push(finding);
  }

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const finding of kept) counts[finding.severity] += 1;
  const recomputed = Math.max(0, Math.min(100, 100 - SEVERITIES.reduce((total, severity) => total + counts[severity] * WEIGHT[severity], 0)));
  if (Math.abs(recomputed - audit.score) > 0.5) problems.push(`the score said ${audit.score}, the severities add up to ${recomputed}`);
  const score = recomputed;
  const grade = score >= 90 ? "A" : score >= 78 ? "B" : score >= 64 ? "C" : score >= 48 ? "D" : score >= 30 ? "E" : "F";
  const checked = { ...audit, findings: kept, counts, score, grade };

  const lines: string[] = [];
  lines.push(`# Security audit — ${new URL(checked.finalUrl).hostname}`, "");
  lines.push(`**${grade} · ${score}/100** · ${new Date(auditedAt).toISOString().slice(0, 16).replace("T", " ")} UTC · ${checked.findings.length} findings · ${checked.passed.length} checks passed`, "");
  lines.push(`| severity | count |` , `| --- | --- |`);
  for (const severity of SEVERITIES) lines.push(`| ${severity} | ${counts[severity]} |`);
  lines.push("", `Target: ${checked.finalUrl} · HTTP ${checked.status} · ${checked.ms} ms${checked.tls ? ` · certificate valid ${checked.tls.days} days (${checked.tls.issuer})` : ""}`, "");

  if (kept.length) {
    lines.push("## Findings", "");
    for (const finding of kept) {
      lines.push(`### ${finding.severity.toUpperCase()} — ${finding.title}`, "", `- **Rule:** \`${finding.id}\` (${finding.phase})`, `- **Evidence:** ${finding.evidence}`, `- **Fix:** ${finding.fix}`);
      if (finding.url) lines.push(`- **Where:** ${finding.url}`);
      lines.push("");
    }
  } else {
    lines.push("## Findings", "", "Nothing was found by the checks that ran. That is not a proof the site is safe — it is a proof these checks came back clean.", "");
  }

  if (checked.passed.length) {
    lines.push("## Passed", "");
    for (const item of checked.passed) lines.push(`- ${item.label} (\`${item.id}\`)`);
    lines.push("");
  }

  const exposed = checked.probes.filter((probe) => probe.verdict === "exposed");
  lines.push("## Probes", "", `| path | status | verdict |`, `| --- | --- | --- |`);
  for (const probe of checked.probes) lines.push(`| \`${probe.path}\` | ${probe.status || "—"} | ${probe.verdict} |`);
  if (exposed.length) lines.push("", `${exposed.length} path(s) answered with content that should never be public.`);
  lines.push("");

  if (checked.cookies.length) {
    lines.push("## Cookies", "", `| name | Secure | HttpOnly | SameSite |`, `| --- | --- | --- | --- |`);
    for (const cookie of checked.cookies) lines.push(`| ${cookie.name} | ${cookie.secure ? "yes" : "**no**"} | ${cookie.httpOnly ? "yes" : "**no**"} | ${cookie.sameSite} |`);
    lines.push("");
  }

  if (checked.thirdParty.length) {
    lines.push("## Third-party scripts", "", `| host | scripts | without integrity |`, `| --- | --- | --- |`);
    for (const host of checked.thirdParty) lines.push(`| ${host.host} | ${host.scripts} | ${host.withoutIntegrity} |`);
    lines.push("");
  }

  if (problems.length) {
    lines.push("## Dropped by validation", "", ...problems.map((problem) => `- ${problem}`), "");
  }
  lines.push("---", "", "Checked by opening the site itself: response headers, cookies, TLS, CORS, the usual secret files, and the HTML that was served. Nothing here is inferred, and a clean result only means these checks came back clean.");

  return {
    ok: problems.length === 0,
    audit: checked,
    problems,
    markdown: lines.join("\n"),
    json: {
      schema: "zin.security/1",
      target: audit.url,
      finalUrl: checked.finalUrl,
      auditedAt,
      grade,
      score,
      counts,
      findings: kept.map((finding) => ({ id: finding.id, title: finding.title, severity: finding.severity, phase: finding.phase, evidence: finding.evidence, fix: finding.fix, url: finding.url })),
      passes: checked.passed.map((item) => item.id),
      probes: checked.probes.map((probe) => ({ path: probe.path, status: probe.status, verdict: probe.verdict })),
    },
  };
}

/** One short line for a model that must not re-audit by talking. */
export function auditText(report: VerifiedReport): string {
  const { audit } = report;
  const head = `${audit.finalUrl} · ${audit.grade} (${audit.score}/100) · ${audit.findings.length} findings`;
  const worst = audit.findings.filter((finding) => finding.severity === "critical" || finding.severity === "high").slice(0, 6);
  const lines = worst.map((finding) => `- ${finding.severity.toUpperCase()} ${finding.title} — ${finding.evidence} → ${finding.fix}`);
  return [head, lines.length ? lines.join("\n") : "- nothing critical or high", `passed: ${audit.passed.map((item) => item.id).join(", ") || "none"}`].join("\n");
}
