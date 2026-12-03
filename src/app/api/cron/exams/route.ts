import { isAdmin, userFromRequest } from "@/auth/current";
import { listExamRuns, regressionsBetween, runExam } from "@/router/chat-exams";
import { generateRevisionCards } from "@/router/chat-revisions";
import { processPendingJobs } from "@/router/jobs";
import { runSelfAudit } from "@/router/self-audit";

/* /api/cron/exams — pilier N4 n°1 : l'évaluation continue.
   Déclenché par Vercel Cron (vercel.json : hebdomadaire) avec l'en-tête
   Authorization: Bearer <CRON_SECRET>, ou manuellement par le propriétaire.
   Relance la batterie fixe, compare au passage précédent et rend la liste
   des RÉGRESSIONS (contrôles verts devenus rouges) — le signal qui compte. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const bearer = request.headers.get("authorization") ?? "";
  const viaCron = Boolean(secret) && bearer === `Bearer ${secret}`;
  if (!viaCron) {
    const user = await userFromRequest(request);
    if (!user || !isAdmin(user)) return Response.json({ error: "Cron ou propriétaire uniquement." }, { status: 401 });
  }
  const [previous] = await listExamRuns(1);
  const run = await runExam();
  const regressions = regressionsBetween(previous ?? null, run);
  /* Boucle d'apprentissage (pilier n°2) : chaque passage hebdomadaire
     régénère aussi les fiches de révision depuis le journal de qualité —
     elles attendent ensuite la décision du propriétaire sur /chat-quality.
     Et l'auto-audit proactif joint son score : les constats rouges/orange
     sont le signal, pas un correctif automatique. */
  const jobsProcessed = await processPendingJobs(5).catch(() => 0);
  const revisions = await generateRevisionCards().catch(() => null);
  const audit = runSelfAudit();
  return Response.json({
    run,
    previousScore: previous ? `${previous.score}/${previous.total}` : null,
    regressions,
    revisionCards: revisions ? revisions.length : null,
    jobsProcessed,
    selfAudit: { score: audit.score, counts: audit.counts, alerts: audit.findings.filter((f) => f.severity !== "vert").slice(0, 10) },
  });
}
