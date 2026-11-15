import { dbConfigured, one, query, t } from "@/db";
import type { AtelierRun } from "./types";

/* La course reprenable — la réponse au trou « lifecycle » de l'article.
 *
 * Le problème, dit sans détour : `maxDuration = 300` sur Vercel, et une seule mission vidéo demande
 * 150 s. Deux vidéos, ou une vidéo plus un site, et la fonction est tuée au milieu. Aujourd'hui le
 * compte est débité au départ et le client repart avec un livrable sur trois — et rien ne le dit.
 *
 * La correction tient en une phrase : **l'état de la course est écrit après chaque mission**, dans la
 * ligne `atelier_courses`. Si la fonction meurt, un second appel portant le même `run.id` repart de
 * cet état, ne relance pas ce qui est déjà livré et ne refacture que ce qui reste.
 *
 * Deux règles :
 *   1. pas de base de données (`DATABASE_URL` absent) → la course n'est pas reprenable, et le rapport
 *      le dit au lieu de faire semblant ;
 *   2. une course appartient à un compte. La reprise vérifie le propriétaire : un identifiant volé
 *      ne donne pas accès à un rapport.
 */

export type CourseRow = {
  id: string;
  owner: string;
  run: AtelierRun;
  /** what the account was actually billed, across every attempt of this course */
  charged: number;
  /** true once nothing is left to run */
  done: boolean;
};

/** true when the course can be stored, i.e. when a database is connected */
export function courseStorable(): boolean {
  return dbConfigured();
}

/** writes the state of a course after a mission. Never throws: a checkpoint that fails must not
    turn a paid run into an error page — but it is counted so the report can say the course is not
    resumable. */
let writeFailures = 0;
export function checkpointFailures(): number {
  return writeFailures;
}

export async function saveCourse(input: {
  id: string;
  owner: string;
  run: AtelierRun;
  charged: number;
  done: boolean;
}): Promise<boolean> {
  if (!dbConfigured()) return false;
  try {
    await query(
      `insert into ${t("atelier_courses")} (id, owner, run, charged, done, updated_at)
       values ($1, $2, $3::jsonb, $4, $5, now())
       on conflict (id) do update set
         run = excluded.run,
         charged = excluded.charged,
         done = excluded.done,
         updated_at = now()`,
      [input.id, input.owner, JSON.stringify(input.run), Math.max(0, Math.round(input.charged)), input.done],
    );
    return true;
  } catch {
    writeFailures += 1;
    return false;
  }
}

/** reads a course back, but only for the account that owns it */
export async function loadCourse(id: string, owner: string): Promise<CourseRow | null> {
  if (!dbConfigured()) return null;
  const row = await one<{ id: string; owner: string; run: AtelierRun; charged: number; done: boolean }>(
    `select id, owner, run, charged, done from ${t("atelier_courses")} where id = $1 and owner = $2`,
    [id, owner],
  ).catch(() => null);
  if (!row) return null;
  return {
    id: row.id,
    owner: row.owner,
    run: row.run,
    charged: Number(row.charged) || 0,
    done: Boolean(row.done),
  };
}

/** the missions still waiting, i.e. everything the previous attempt did not decide */
export function remaining(run: AtelierRun) {
  return run.missions.filter((mission) => mission.state === "planifiee");
}

/** adds what this attempt spent to what the previous ones already spent */
export async function addCharge(id: string, owner: string, tokens: number): Promise<number> {
  if (!dbConfigured()) return tokens;
  const row = await one<{ charged: number }>(
    `update ${t("atelier_courses")} set charged = charged + $3, updated_at = now()
     where id = $1 and owner = $2 returning charged`,
    [id, owner, Math.max(0, Math.round(tokens))],
  ).catch(() => null);
  return row ? Number(row.charged) : tokens;
}

/** old courses are pruned: a checkpoint is a recovery aid, not an archive */
export async function pruneCourses(days = 14): Promise<void> {
  if (!dbConfigured()) return;
  await query(`delete from ${t("atelier_courses")} where updated_at < now() - ($1 || ' days')::interval`, [
    String(days),
  ]).catch(() => undefined);
}
