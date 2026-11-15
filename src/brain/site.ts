/* The brain of a whole site — one report instead of seven tools.
 *
 * A person does not want "a security audit" and then "an SEO audit" and then "a reverse pass"; they
 * want to know what is wrong with their site, in what order to fix it, and what each thing actually
 * means. So this module runs the three real readers we already have — securityAudit, seoAudit and
 * reverseTarget — over the same address, and merges what they observed into one document:
 *
 *   · one grade, and it is the WEAKER of the two halves (a site is as strong as its weakest half —
 *     an average would let a perfect SEO score hide an exposed .env file);
 *   · one priority list, merged across both, ordered by what a bad actor or a search engine hits
 *     first, with the evidence and the fix beside each item;
 *   · one plain-text body the terminal, the agent and a report can all print.
 *
 * Everything is observed: each line traces to a check that ran just now. Nothing here is generated
 * by a model, and nothing is claimed that the readers did not see.
 */

import { reverseTarget } from "@/agent/reverse";
import { seoAudit, type SeoAudit } from "@/seo/audit";
import { securityAudit, severityLine, type SecurityAudit } from "@/security/audit";
import { buildReport } from "@/security/report";

export type Priority = { rank: number; title: string; severity: "critical" | "high" | "medium" | "low"; evidence: string; fix: string; from: "security" | "seo" | "surface" };

export type BrainSection = {
  id: "security" | "seo" | "surface";
  title: string;
  grade: string;
  score: number;
  headline: string;
  lines: string[];
};

export type Brain = {
  ok: true;
  host: string;
  finalUrl: string;
  grade: string;
  score: number;
  gradeWhy: string;
  sections: BrainSection[];
  priorities: Priority[];
  counts: { security: number; seo: number; passed: number };
  ms: number;
};

const LETTER = (score: number) => (score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : score >= 45 ? "E" : "F");

/** The merge: security findings and failed SEO checks become one list, ordered by what is hit first. */
function prioritiesOf(security: SecurityAudit, seo: SeoAudit, surface: string[]): Priority[] {
  const out: Priority[] = [];
  const severityRank = { critical: 0, high: 1, medium: 2, low: 3 } as const;

  for (const finding of security.findings) {
    if (finding.severity === "info") continue;
    out.push({
      rank: 0,
      title: finding.title,
      severity: finding.severity,
      evidence: finding.evidence,
      fix: finding.fix,
      from: "security",
    });
  }
  for (const check of seo.checks) {
    if (check.ok) continue;
    out.push({
      rank: 0,
      title: check.label,
      /* an SEO miss is not a breach: it is capped at medium, and the order inside the list keeps
         security above it at the same level */
      severity: check.weight >= 8 ? "medium" : "low",
      evidence: check.detail,
      fix: check.fix ?? "see the SEO report for the exact change",
      from: "seo",
    });
  }
  for (const line of surface) {
    out.push({
      rank: 0,
      title: "What the site tells the world",
      severity: "low",
      evidence: line.slice(0, 160),
      fix: "Read the surface section: what is public by design stays; what leaked by accident gets removed.",
      from: "surface",
    });
  }

  /* security before SEO at the same severity: a hole costs money today, a ranking costs it slower */
  const order = { security: 0, surface: 1, seo: 2 } as const;
  return out
    .sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || order[a.from] - order[b.from])
    .slice(0, 12)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function siteBrain(target: string, options: { surface?: boolean } = {}): Promise<Brain | { ok: false; error: string }> {
  const started = Date.now();
  const [security, seo, surface] = await Promise.allSettled([
    securityAudit({ url: target }),
    seoAudit({ url: target, keywords: false }),
    options.surface === false ? Promise.resolve({ ok: true, host: "", headline: "", text: "" }) : reverseTarget(target),
  ]);

  const securityResult = security.status === "fulfilled" ? security.value : null;
  /* securityAudit answers either a full audit (ok: true) or { ok: false, error } */
  const secure = securityResult && "findings" in securityResult ? (securityResult as SecurityAudit) : null;
  if (!secure) {
    const reason =
      securityResult && "error" in securityResult
        ? String(securityResult.error)
        : security.status === "rejected" && security.reason instanceof Error
          ? security.reason.message
          : "the site could not be read";
    return { ok: false, error: reason };
  }

  const seoValue = seo.status === "fulfilled" ? seo.value : null;
  const seoCandidate = seoValue && "ok" in seoValue && seoValue.ok ? (seoValue as SeoAudit) : null;
  /* A site that answers 403/429 to our reader has not been judged: scoring the block page would tell
     a client their site is bad because it refused us. Not judged, not counted, said out loud. */
  const seoOk = seoCandidate && seoCandidate.status === 200 ? seoCandidate : null;
  const refusedSeo = seoCandidate && seoCandidate.status !== 200 ? seoCandidate.status : null;
  const refusedUs = secure.status >= 400 ? secure.status : null;

  /* the same validated report the /security page prints — a finding whose evidence does not hold
     up was already dropped there, and it must not come back here through the merge */
  buildReport(secure, new Date().toISOString());
  const surfaceText = surface.status === "fulfilled" && surface.value && "text" in surface.value ? String(surface.value.text) : "";
  /* only the lines that are findings, not the whole reverse transcript */
  const surfaceLines = surfaceText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 24 && /(expos|public|leak|trouv|found|visible|open)/i.test(line))
    .slice(0, 4);

  const securityScore = secure.score;
  const seoScore = seoOk ? seoOk.score : -1;
  const score = seoScore >= 0 ? Math.min(securityScore, seoScore) : securityScore;
  const grade = LETTER(score);

  const sections: BrainSection[] = [
    {
      id: "security",
      title: "Security",
      grade: secure.grade,
      score: securityScore,
      headline: `${secure.findings.length} findings · ${severityLine(secure)} · ${secure.passed.length} checks passed`,
      lines: secure.findings
        .filter((finding) => finding.severity !== "info")
        .slice(0, 8)
        .map((finding) => `${finding.severity.toUpperCase()} · ${finding.title} — saw: ${finding.evidence} — fix: ${finding.fix}`),
    },
    {
      id: "seo",
      title: "SEO",
      grade: seoOk ? seoOk.grade : "–",
      score: seoScore >= 0 ? seoScore : 0,
      headline: seoOk
        ? `${seoOk.checks.filter((check) => check.ok).length}/${seoOk.checks.length} checks pass · ${seoOk.words} words · ${seoOk.links.internal} internal links · ${seoOk.ttfbMs} ms to first byte`
        : refusedSeo
          ? `not judged: the site answered HTTP ${refusedSeo} to this reader — that is a block page, not the page a visitor gets, so it is not scored`
          : "the SEO reader could not open the page",
      lines: seoOk
        ? seoOk.checks.filter((check) => !check.ok).slice(0, 8).map((check) => `${check.label} — ${check.detail}${check.fix ? ` — fix: ${check.fix}` : ""}`)
        : [],
    },
    {
      id: "surface",
      title: "What the site shows the world",
      grade: surfaceLines.length ? "see below" : "clean",
      score: 0,
      headline: surfaceText ? surfaceText.split("\n")[0]!.slice(0, 140) : "the surface pass was skipped",
      lines: surfaceLines,
    },
  ];

  const priorities = prioritiesOf(secure, seoOk ?? ({ checks: [], score: 0, grade: "–" } as unknown as SeoAudit), surfaceLines);

  return {
    ok: true,
    host: new URL(secure.finalUrl).hostname,
    finalUrl: secure.finalUrl,
    grade,
    score,
    gradeWhy:
      (seoScore >= 0
        ? `the weaker of security (${securityScore}) and SEO (${seoScore}) — an average would let a perfect score on one half hide a hole on the other`
        : `security only (${securityScore}) — the SEO half was not judged`) +
      (refusedUs ? ` · the site answered HTTP ${refusedUs} to this reader, so the findings describe that response, not the page a browser would see` : ""),
    sections,
    priorities,
    counts: { security: secure.findings.length, seo: seoOk?.checks.filter((check) => !check.ok).length ?? 0, passed: secure.passed.length },
    ms: Date.now() - started,
  };
}

/** The whole brain as plain text: what the terminal, the agent and a saved report all print. */
export function brainText(brain: Brain): string {
  const head = [
    `${brain.finalUrl} · site grade ${brain.grade} (${brain.score}/100)`,
    brain.gradeWhy,
    "",
    ...brain.sections.map((section) => `${section.title.padEnd(10)} ${section.grade.padStart(3)} · ${section.headline}`),
    "",
    "Fix in this order:",
  ];
  const body = brain.priorities.map((item) => `${String(item.rank).padStart(2)}. [${item.severity}] ${item.title}\n    saw: ${item.evidence.slice(0, 200)}\n    fix: ${item.fix}`);
  return [...head, ...body, "", `${brain.counts.security} security findings · ${brain.counts.seo} SEO misses · ${brain.counts.passed} security checks clean · ${brain.ms} ms`].join("\n");
}
