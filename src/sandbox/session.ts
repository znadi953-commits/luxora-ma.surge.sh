/* A notebook that remembers.

   The sandbox is five seconds, no network, no disk — that does not change, and pretending
   otherwise would be the lie this file exists to avoid. What changes: the work is not lost.

   A run may name a session. Before it starts, the variables the last run *returned* are injected as
   `state`, and the files it wrote are injected as `files` (read/write/list, backed by Postgres).
   Whatever the run returns becomes the next run's `state`. So the second step of an analysis starts
   where the first stopped, on any device, a week later — a real interpreter, with memory. */

import { query, t } from "@/db";

export type Session = { id: string; name: string; state: Record<string, unknown>; files: Record<string, string>; runs: number; updated_at: string };

const MAX_STATE_BYTES = 200_000;
const MAX_FILE_BYTES = 100_000;
const MAX_FILES = 20;
const NAME = /^[a-z0-9][a-z0-9_-]{1,31}$/;

export function cleanName(name: string): string {
  return (name ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
}

export function isName(name: string): boolean {
  return NAME.test(name);
}

export async function readSession(userId: string, name: string): Promise<Session | null> {
  if (!isName(name)) return null;
  const rows = await query<{ id: string; name: string; state: unknown; files: unknown; runs: number; updated_at: string }>(
    `select id, name, state, files, runs, updated_at from ${t("sbx_sessions")} where user_id = $1 and name = $2 limit 1`,
    [userId, name],
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  const parse = (value: unknown): Record<string, unknown> => {
    if (!value) return {};
    if (typeof value === "string") {
      try {
        return JSON.parse(value) as Record<string, unknown>;
      } catch {
        return {};
      }
    }
    return value as Record<string, unknown>;
  };
  return { ...row, state: parse(row.state), files: parse(row.files) as Record<string, string> };
}

/** Save what this run produced. Called only when the caller asked to keep the session. */
export async function writeSession(input: { userId: string; name: string; state?: unknown; files?: Record<string, string> }): Promise<{ session: Session } | { error: string }> {
  const name = cleanName(input.name);
  if (!isName(name)) return { error: "A session name is 2–32 characters: lowercase letters, digits, dashes or underscores." };

  let state: Record<string, unknown> = {};
  if (input.state && typeof input.state === "object" && !Array.isArray(input.state)) {
    const text = JSON.stringify(input.state);
    if (text.length > MAX_STATE_BYTES) return { error: `That state is ${Math.round(text.length / 1024)} KB; a session holds ${MAX_STATE_BYTES / 1000} KB.` };
    state = JSON.parse(text) as Record<string, unknown>;
  }

  const files: Record<string, string> = {};
  for (const [file, body] of Object.entries(input.files ?? {}).slice(0, MAX_FILES)) {
    if (typeof body !== "string" || body.length > MAX_FILE_BYTES) continue;
    files[file.slice(0, 60)] = body;
  }

  const existing = await readSession(input.userId, name);
  /* a run that returns nothing keeps the state it was given: forgetting is explicit, not accidental */
  const merged = input.state === undefined ? (existing?.state ?? {}) : state;
  const mergedFiles = input.files === undefined ? (existing?.files ?? {}) : files;

  const rows = await query<{ id: string; name: string; state: unknown; files: unknown; runs: number; updated_at: string }>(
    `insert into ${t("sbx_sessions")} (id, user_id, name, state, files, runs, updated_at)
       values ($1,$2,$3,$4::jsonb,$5::jsonb,1, now())
     on conflict (user_id, name) do update
       set state = $4::jsonb, files = $5::jsonb, runs = ${t("sbx_sessions")}.runs + 1, updated_at = now()
     returning id, name, state, files, runs, updated_at`,
    [existing?.id ?? `ss_${Math.random().toString(36).slice(2, 10)}`, input.userId, name, JSON.stringify(merged), JSON.stringify(mergedFiles)],
  ).catch(() => []);
  if (!rows.length) return { error: "The session could not be saved." };
  const row = rows[0];
  return { session: { ...row, state: merged, files: mergedFiles } };
}

export async function listSessions(userId: string): Promise<{ name: string; runs: number; state: { key: string; type: string }[]; files: string[]; updated_at: string }[]> {
  const rows = await query<{ name: string; state: unknown; files: unknown; runs: number; updated_at: string }>(
    `select name, state, files, runs, updated_at from ${t("sbx_sessions")} where user_id = $1 order by updated_at desc limit 20`,
    [userId],
  ).catch(() => []);
  return rows.map((row) => {
    const state = (typeof row.state === "string" ? JSON.parse(row.state || "{}") : row.state) as Record<string, unknown> | null;
    const files = (typeof row.files === "string" ? JSON.parse(row.files || "{}") : row.files) as Record<string, string> | null;
    return {
      name: row.name,
      runs: row.runs,
      state: Object.entries(state ?? {}).map(([key, value]) => ({ key, type: Array.isArray(value) ? "array" : typeof value })),
      files: Object.keys(files ?? {}),
      updated_at: row.updated_at,
    };
  });
}

export async function dropSession(userId: string, name: string): Promise<boolean> {
  const rows = await query<{ id: string }>(`delete from ${t("sbx_sessions")} where user_id = $1 and name = $2 returning id`, [userId, cleanName(name)]).catch(() => []);
  return rows.length > 0;
}
