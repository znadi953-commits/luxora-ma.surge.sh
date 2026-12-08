import { dbConfigured, one, query, t } from "@/db";

/* « Project mode » (batch 17, 2026-12-09) — les chantiers longs, reprenables.
 *
 * Un projet = un titre + ≤8 étapes persistées dans agent_projects. Le chat
 * (chemin « kaml 3la khdma » des assistants, batch 16) injecte l'étape en cours
 * dans le prompt et N'AVANCE l'étape que si la réponse contient la ligne
 * « ✅ Étape terminée » — déterministe, vérifiable, zéro progression inventée.
 * Le studio's agents (/agent, outil `project`) créent et closent ces projets.
 *
 * Un seul projet ACTIVE à la fois (le plus récent). Les étapes précédentes
 * restent dans steps avec leur note ; rien n'est écrasé, rien n'est inventé. */

export type ProjectStep = { label: string; done: boolean; note: string };
export type AgentProject = {
  id: number;
  title: string;
  steps: ProjectStep[];
  status: "active" | "done" | "paused";
  created_at: string;
  updated_at: string;
};

export const MAX_STEPS = 8;

export function projectPersistable(): boolean {
  return dbConfigured();
}

function cleanLabel(value: unknown, max = 140): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function createProject(title: string, stepLabels: string[]): Promise<{ ok: boolean; id?: number; reason?: string }> {
  const cleanTitle = cleanLabel(title, 120);
  if (cleanTitle.length < 4) return { ok: false, reason: "title-too-short" };
  const steps = [...new Set((stepLabels ?? []).map((s) => cleanLabel(s)).filter((s) => s.length >= 3))].slice(0, MAX_STEPS);
  if (steps.length < 2) return { ok: false, reason: "need-at-least-2-steps" };
  if (!dbConfigured()) return { ok: false, reason: "no-database" };
  const payload: ProjectStep[] = steps.map((label) => ({ label, done: false, note: "" }));
  try {
    const row = await one<{ id: number | string }>(
      `insert into ${t("agent_projects")} (title, steps) values ($1, $2::jsonb) returning id`,
      [cleanTitle, JSON.stringify(payload)],
    );
    return { ok: true, id: row?.id != null ? Number(row.id) : undefined };
  } catch {
    return { ok: false, reason: "insert-failed" };
  }
}

export async function currentProject(): Promise<AgentProject | null> {
  if (!dbConfigured()) return null;
  try {
    const rows = await query<AgentProject>(
      `select id, title, steps, status, created_at, updated_at from ${t("agent_projects")} where status = 'active' order by updated_at desc limit 1`,
    );
    const p = rows[0];
    if (!p) return null;
    return { ...p, id: Number(p.id), steps: Array.isArray(p.steps) ? p.steps : JSON.parse(String(p.steps)) };
  } catch {
    return null;
  }
}

export function currentStep(project: AgentProject): { index: number; step: ProjectStep } | null {
  const index = project.steps.findIndex((s) => !s.done);
  if (index < 0) return null;
  return { index, step: project.steps[index]! };
}

export async function markStepDone(projectId: number, note: string): Promise<AgentProject | null> {
  if (!Number.isFinite(projectId) || projectId <= 0 || !dbConfigured()) return null;
  try {
    const rows = await query<AgentProject>(`select id, title, steps, status, created_at, updated_at from ${t("agent_projects")} where id = $1`, [Math.floor(projectId)]);
    const p = rows[0];
    if (!p) return null;
    const steps: ProjectStep[] = Array.isArray(p.steps) ? p.steps : JSON.parse(String(p.steps));
    const index = steps.findIndex((s) => !s.done);
    if (index < 0) return { ...p, id: Number(p.id), steps };
    steps[index] = { ...steps[index]!, done: true, note: cleanLabel(note, 200) };
    const allDone = steps.every((s) => s.done);
    await query(`update ${t("agent_projects")} set steps = $2::jsonb, status = $3, updated_at = now() where id = $1`, [
      Math.floor(projectId),
      JSON.stringify(steps),
      allDone ? "done" : "active",
    ]);
    return { ...p, id: Number(p.id), steps, status: allDone ? "done" : "active" };
  } catch {
    return null;
  }
}

export async function closeProject(projectId: number): Promise<boolean> {
  if (!Number.isFinite(projectId) || projectId <= 0 || !dbConfigured()) return false;
  try {
    const rows = await query<{ id: number | string }>(`update ${t("agent_projects")} set status = 'paused', updated_at = now() where id = $1 returning id`, [Math.floor(projectId)]);
    return rows.length > 0;
  } catch {
    return false;
  }
}

/* ── markers (déterministes, vérifiables) ─────────────────────────────── */
export const STEP_DONE_MARKER = /(?:✅\s*)?[ée]tape\s+termin[ée]e/i;
export function hasStepDoneMarker(text: string): boolean {
  return STEP_DONE_MARKER.test(text);
}
/** « PROJET: titre | étape 1 | étape 2 … » en fin de réponse du modèle. */
export function parseProjectMarker(text: string): { title: string; steps: string[] } | null {
  const match = /PROJET\s*:\s*([^\n|]{4,120})((?:\s*\|\s*[^\n|]{3,140}){1,7})\s*\n?/i.exec(text ?? "");
  if (!match) return null;
  const title = cleanLabel(match[1]);
  const steps = (match[2] ?? "")
    .split("|")
    .map((s) => cleanLabel(s))
    .filter((s) => s.length >= 3)
    .slice(0, MAX_STEPS);
  if (!title || steps.length < 2) return null;
  return { title, steps };
}
