import { NextResponse } from "next/server";

import { securityAudit, type SecurityAudit } from "@/security/audit";
import { buildReport } from "@/security/report";
import { routeChatComplete } from "@/router/engine";
import { buildSiteDoctorPrompt } from "@/site-doctor/prompt";

/* POST /api/site-doctor — Site Doctor passive audit, public.
 *
 * Réel : securityAudit() ouvre le site (headers, cookies, TLS, .env/.git, etc.)
 * et rend des findings avec preuve. Ensuite, si demandé, le routeur résume en FR/Darija
 * sans inventer de finding hors liste.
 *
 * Limite : pas de port scan / brute force — passif uniquement.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

const HITS = new Map<string, number[]>();
const WINDOW = 60_000;
const MAX = 6; // public : 6 audits / min / IP

function allowed(ip: string): boolean {
  const now = Date.now();
  const arr = (HITS.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (arr.length >= MAX) return false;
  arr.push(now);
  HITS.set(ip, arr);
  if (HITS.size > 4000) for (const [k, v] of HITS) if (!v.some((t) => now - t < WINDOW)) HITS.delete(k);
  return true;
}
function ipOf(req: Request): string {
  const f = req.headers.get("x-forwarded-for") ?? "";
  return (f.split(",")[0] || req.headers.get("x-real-ip") || "local").trim();
}

function advisoryPrompt(audit: SecurityAudit, lang: string): string {
  const findings =
    audit.findings
      .slice(0, 16)
      .map((f) => `[${f.id}] ${f.severity.toUpperCase()} ${f.title} — preuve: ${f.evidence} — fix: ${f.fix} — vérifié: ${f.verified}`)
      .join("\n") || "none";
  return [
    `Site: ${audit.finalUrl} · HTTP ${audit.status} · Grade ${audit.grade} (${audit.score}/100)`,
    `Langue: ${lang}`,
    `Findings:\n${findings}`,
    `Passés: ${audit.passed.map((p) => p.id).join(", ") || "aucun"}`,
    `Exposés: ${audit.probes.filter((p) => p.verdict === "exposed").map((p) => p.path).join(", ") || "aucun"}`,
  ].join("\n\n");
}

export async function POST(req: Request) {
  const ip = ipOf(req);
  if (!allowed(ip)) {
    return NextResponse.json({ error: "Trop d'audits — attends une minute." }, { status: 429 });
  }

  let body: { url?: string; lang?: string; withAi?: boolean } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "JSON attendu : { url }" }, { status: 400 });
  }
  const raw = typeof body.url === "string" ? body.url.trim().slice(0, 400) : "";
  if (!raw) return NextResponse.json({ error: "Donne l'adresse du site (ex: mariasnack.ma)." }, { status: 400 });
  const lang = body.lang === "en" ? "en" : body.lang === "ar" ? "ar" : body.lang === "darija" ? "darija" : "fr";
  const wantAi = body.withAi !== false;

  const result = await securityAudit({ url: raw });
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const report = buildReport(result, new Date().toISOString());

  let summary: { text: string; model: string } | null = null;
  if (wantAi) {
    try {
      const sys = buildSiteDoctorPrompt({ url: result.finalUrl, lang: lang as never, ownerVerified: false }, advisoryPrompt(result, lang));
      // on garde le prompt builder pour la cohérence, mais on envoie en 2 messages (system + user)
      const completion = await routeChatComplete(
        "auto",
        [
          { role: "system", content: sys },
          { role: "user", content: advisoryPrompt(result, lang) },
        ],
        { temperature: 0.25, maxTokens: 650, signal: AbortSignal.timeout(30_000) }
      );
      summary = { text: completion.content.trim().slice(0, 4000), model: completion.model };
    } catch (e) {
      summary = {
        text: `Le résumé IA n'a pas répondu (${e instanceof Error ? e.message.slice(0, 90) : "erreur"}). Les findings ci-dessus restent l'audit vérifié.`,
        model: "none",
      };
    }
  }

  return NextResponse.json({
    audit: report.audit,
    markdown: report.markdown,
    json: report.json,
    text: report.audit ? "" : "",
    summary,
    note: "Audit passif uniquement — aucun port scan ni brute force. Preuves jointes à chaque finding. Ce n'est pas un pentest.",
  });
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    usage: "POST { url: 'mariasnack.ma', lang: 'fr|darija|en|ar', withAi?: boolean } → { audit, markdown, summary }",
    limits: "6 audits / minute / IP, passif uniquement",
  });
}
