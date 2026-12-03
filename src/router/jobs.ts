import { query, t } from "@/db";
import { frontierSelfChecks, simulate } from "./frontier";
import { runSelfAudit } from "./self-audit";

/* Background workers (lot « 30 réels » n°6) : l'utilisateur dépose une tâche
   longue ; elle s'exécute à la demande ou au passage du cron, et le résultat
   l'attend. Kinds déterministes uniquement — pas d'action externe. */

export type Job = { id: number; kind: string; payload: string; status: string; result: string; created_at: string; done_at: string | null };
export const JOB_KINDS = ["self-audit", "frontier-checks", "simulation"] as const;

export async function enqueueJob(userId: string, kind: string, payload: string): Promise<Job | null> {
  if (!(JOB_KINDS as readonly string[]).includes(kind)) return null;
  try {
    const rows = await query<Job>(`insert into ${t("chat_jobs")} (user_id, kind, payload) values ($1, $2, $3) returning id, kind, payload, status, result, created_at, done_at`, [userId, kind, payload.slice(0, 500)]);
    return rows[0] ?? null;
  } catch { return null; }
}

export async function listJobs(userId: string, limit = 20): Promise<Job[]> {
  try {
    return await query<Job>(`select id, kind, payload, status, result, created_at, done_at from ${t("chat_jobs")} where user_id = $1 order by created_at desc limit $2`, [userId, limit]);
  } catch { return []; }
}

export function runJobKind(kind: string, payload: string): string {
  if (kind === "self-audit") {
    const a = runSelfAudit();
    return `Auto-audit : ${a.score.rouge} rouge, ${a.score.orange} orange, ${a.score.vert} vert (${a.counts.skills} compétences, ${a.counts.specialists} spécialistes).`;
  }
  if (kind === "frontier-checks") {
    const checks = frontierSelfChecks();
    return `Frontier : ${checks.filter((c) => c.ok).length}/${checks.length} vérifications passent.`;
  }
  const sim = simulate(1000, [{ name: payload || "scénario", probability: 0.3, impact: -500 }, { name: "opportunité", probability: 0.25, impact: 1200 }]);
  return `Simulation : attendu ${sim.expected}, P10 ${sim.p10}, P50 ${sim.p50}, P90 ${sim.p90}, perte ${sim.lossProbability} %.`;
}

export async function processPendingJobs(limit = 5): Promise<number> {
  let done = 0;
  try {
    const pending = await query<Job>(`select id, kind, payload, status, result, created_at, done_at from ${t("chat_jobs")} where status = 'en attente' order by created_at asc limit $1`, [limit]);
    for (const job of pending) {
      const result = runJobKind(job.kind, job.payload);
      await query(`update ${t("chat_jobs")} set status = 'terminé', result = $2, done_at = now() where id = $1`, [job.id, result]);
      done++;
    }
  } catch { /* file indisponible : on réessaiera au prochain passage */ }
  return done;
}
