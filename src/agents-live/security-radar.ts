/* Zin Live — Security Radar: الجسر بين Zin Live Studio (حوار الحارس) وبين محرك الـcyber
   الجاهز فالموقع (src/cyber/run.ts — 8 متخصصين على نفس التدقيق الحقيقي: HTTP/TLS/DNS/probes).
   ما كيتكال إلا بحال server-side dev-side admin حول أصل واحد: السيت ديالنا. */

import { runCyber } from "@/cyber/run";

const DEFAULT_ORIGIN = "https://luxora-studio-blush.vercel.app";

/** أصل التدقيق — السيت ديالنا فالـprod، ممنوع أي هدف آخر من محادثة الحوار. */
export function radarTarget(): string {
  const raw = (process.env.SECURITY_RADAR_TARGET ?? process.env.NEXT_PUBLIC_SITE_ORIGIN ?? DEFAULT_ORIGIN).trim();
  return raw || DEFAULT_ORIGIN;
}

export type RadarDigest = {
  target: string;
  host: string;
  ranAt: string;
  score: number;
  grade: string;
  ms: number;
  findings: { id: string; severity: string; title: string }[];
  exposedPaths: string[];
  specialist: { nameAr: string; status: string }[];
  roadmap24h: string[];
  note: string;
};

export async function securityRadar(): Promise<{ ok: true; data: RadarDigest } | { ok: false; error: string }> {
  const target = radarTarget();
  const started = Date.now();
  /* Preflight: إلا Vercel Firewall (أو أي بوابة) كتحل بينّا والصفحة الحقيقية — الدرج 403/challenge —
     من غير واقي نقول «Grade C» على صفحة ماشي ديالنا. كنرفض صراحة مع عدد retry-after. */
  try {
    const probe = await fetch(target, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; ZinSecurityAudit/1.0; +https://luxora-studio-blush.vercel.app/security)" },
    });
    if (probe.status >= 400) {
      const retry = probe.headers.get("retry-after");
      const mitigated = probe.headers.get("x-vercel-mitigated");
      return {
        ok: false,
        error: `السيت ردّ بـ HTTP ${probe.status}${mitigated ? ` (${mitigated} — Vercel Firewall)` : ""} — هاديك صفحة بلا headers ديال التطبيق، وما نقدرش نعطي grade honest.${retry ? ` عاود جرب بعد ~${retry}s.` : ""}`,
      };
    }
  } catch {
    /* حتى fetch ما خدمش — runCyber كتحملها (https→http fallback) وكترجع error معطّل */
  }
  let report: Awaited<ReturnType<typeof runCyber>>;
  try {
    report = await runCyber({ url: target });
  } catch (error) {
    return { ok: false, error: `التدقيق ما داز: ${error instanceof Error ? error.message.slice(0, 140) : String(error)}` };
  }
  if (!report.ok) return { ok: false, error: report.error };
  const ranked = report.agents
    .flatMap((agent) => agent.findings)
    .sort((a, b) => (["critical", "high", "medium", "low", "info"].indexOf(a.severity) - ["critical", "high", "medium", "low", "info"].indexOf(b.severity)));
  const findings = ranked.slice(0, 6).map((finding) => ({ id: finding.id, severity: finding.severity, title: finding.title }));
  const exposedPaths = (report.agents ?? [])
    .flatMap((agent) => agent.facts)
    .filter((fact) => /exposé|exposed/i.test(fact))
    .slice(0, 5);
  const specialist = report.agents.map((agent) => ({ nameAr: agent.nameAr, status: agent.status }));
  const roadmap24h = (report.roadmap.find((step) => step.horizon === "24 h")?.actions ?? []).slice(0, 4);
  return {
    ok: true,
    data: {
      target, host: report.host, ranAt: report.ranAt,
      score: report.globalScore, grade: report.grade, ms: Date.now() - started,
      findings, exposedPaths, specialist, roadmap24h,
      note: "التدقيق مبني على استجابات HTTP/TLS/DNS حقيقية ديال السيت — ماشي تخمين نموذج.",
    },
  };
}
