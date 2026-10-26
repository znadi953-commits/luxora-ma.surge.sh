/* Zin Data — the backend a page built in the chat needs, without leaving the studio.

   A project is a slug, a key and a mode. Records are JSON. That is the whole contract, because a
   page generated in one HTML file cannot hold a server: it needs somewhere to POST a form to, and
   somewhere to GET the list back from. This is that place — Postgres rows behind a REST endpoint
   with CORS, an API key, per-project read/write rules and a per-account ceiling.

   Nothing here is a database you can query with SQL from the outside: the endpoint takes JSON and
   answers JSON. That is a deliberate limit — an endpoint a stranger can shape into an arbitrary
   query is how the last generation of BaaS breaches started. */

import { createHash, randomBytes } from "node:crypto";

import { query, t } from "@/db";

export type DataMode = "open" | "key";

export type Project = {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  secret: string;
  mode: DataMode;
  note: string;
  created_at: string;
};

export type Record = { id: string; collection: string; data: unknown; created_at: string; updated_at: string };

const MAX_PROJECTS = 6;
const MAX_RECORDS = 5_000;
const MAX_BYTES = 24_000;
const SLUG = /^[a-z0-9][a-z0-9-]{2,31}$/;

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
}

function key(): string {
  return `zd_${randomBytes(18).toString("base64url")}`;
}

function slugFrom(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
}

/** The endpoint the page calls. Absolute, because a published page lives on another origin. */
export function endpoints(slug: string): { list: string; item: string } {
  const base = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://luxora-studio-blush.vercel.app").replace(/\/+$/, "");
  return { list: `${base}/api/data/${slug}`, item: `${base}/api/data/${slug}/<record-id>` };
}

/** The snippet a page needs, written so it can be pasted as-is. */
export function snippet(project: Project): string {
  const { list } = endpoints(project.slug);
  const write = project.mode === "key" ? `,\n  headers: { "content-type": "application/json", "x-zin-key": "${project.secret}" }` : `,\n  headers: { "content-type": "application/json" }`;
  return `// list
const rows = await (await fetch("${list}?collection=main&limit=50")).json();

// add
await fetch("${list}", {
  method: "POST"${write},
  body: JSON.stringify({ collection: "main", data: { name: "Amine", phone: "0600000000" } }),
});`;
}

export async function listProjects(userId: string): Promise<Project[]> {
  return query<Project>(`select id, user_id, name, slug, secret, mode, note, created_at from ${t("data_projects")} where user_id = $1 order by created_at desc limit 20`, [userId]).catch(() => []);
}

export async function createProject(input: { userId: string; name: string; slug?: string; mode?: DataMode; note?: string }): Promise<{ project: Project } | { error: string }> {
  const name = (input.name ?? "").trim().slice(0, 80);
  if (name.length < 2) return { error: "Give the project a name (at least 2 characters)." };
  const existing = await listProjects(input.userId);
  if (existing.length >= MAX_PROJECTS) return { error: `That is ${MAX_PROJECTS} projects, the limit for one account. Drop one first.` };
  const wanted = (input.slug ?? "").trim().toLowerCase();
  const slug = wanted || slugFrom(name);
  if (!SLUG.test(slug)) return { error: "The name needs a slug of 3–32 lowercase letters, digits or dashes (for example `leads-form`)." };
  const taken = await query<{ id: string }>(`select id from ${t("data_projects")} where slug = $1 limit 1`, [slug]).catch(() => []);
  if (taken.length) return { error: `The address \`${slug}\` is taken — choose another.` };
  const project: Project = {
    id: id("dp"),
    user_id: input.userId,
    name,
    slug,
    secret: key(),
    mode: input.mode === "key" ? "key" : "open",
    note: (input.note ?? "").slice(0, 200),
    created_at: new Date().toISOString(),
  };
  await query(
    `insert into ${t("data_projects")} (id, user_id, name, slug, secret, mode, note) values ($1,$2,$3,$4,$5,$6,$7)`,
    [project.id, project.user_id, project.name, project.slug, project.secret, project.mode, project.note],
  );
  return { project };
}

export async function dropProject(userId: string, projectId?: string, slug?: string): Promise<number> {
  const rows = projectId
    ? await query<{ id: string }>(`delete from ${t("data_projects")} where user_id = $1 and id = $2 returning id`, [userId, projectId]).catch(() => [])
    : await query<{ id: string }>(`delete from ${t("data_projects")} where user_id = $1 and slug = $2 returning id`, [userId, slug ?? ""]).catch(() => []);
  for (const row of rows) await query(`delete from ${t("data_records")} where project_id = $1`, [row.id]).catch(() => undefined);
  return rows.length;
}

export async function rotateKey(userId: string, projectId: string): Promise<string | null> {
  const next = key();
  const rows = await query<{ id: string }>(`update ${t("data_projects")} set secret = $3 where user_id = $1 and id = $2 returning id`, [userId, projectId, next]).catch(() => []);
  return rows.length ? next : null;
}

/** The public face: a slug and an optional key. No user id ever comes from the request. */
export async function projectFor(slug: string): Promise<Project | null> {
  if (!SLUG.test(slug)) return null;
  const rows = await query<Project>(`select id, user_id, name, slug, secret, mode, note, created_at from ${t("data_projects")} where slug = $1 limit 1`, [slug]).catch(() => []);
  return rows[0] ?? null;
}

export function sameKey(given: string | null, stored: string): boolean {
  if (!given) return false;
  /* constant-time-ish: compare digests so the length does not leak either */
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(stored).digest();
  let diff = 0;
  for (let index = 0; index < a.length; index++) diff |= a[index] ^ b[index];
  return diff === 0;
}

export function mayRead(project: Project): boolean {
  return project.mode === "open";
}

export function mayWrite(project: Project, given: string | null): boolean {
  return sameKey(given, project.secret);
}

function sizeOf(data: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(data ?? {}), "utf8");
  } catch {
    return Infinity;
  }
}

export async function listRecords(projectId: string, collection: string, limit = 50): Promise<Record[]> {
  const rows = await query<{ id: string; collection: string; data: unknown; created_at: string; updated_at: string }>(
    `select id, collection, data, created_at, updated_at from ${t("data_records")} where project_id = $1 and collection = $2 order by created_at desc limit $3`,
    [projectId, collection, Math.min(200, Math.max(1, limit))],
  ).catch(() => []);
  return rows.map((row) => ({ ...row, data: typeof row.data === "string" ? JSON.parse(row.data) : row.data }));
}

export async function countRecords(projectId: string): Promise<number> {
  const rows = await query<{ n: string }>(`select count(*)::text as n from ${t("data_records")} where project_id = $1`, [projectId]).catch(() => [{ n: "0" }]);
  return Number(rows[0]?.n ?? 0);
}

export async function insertRecord(input: { projectId: string; collection?: string; data: unknown }): Promise<{ record: Record } | { error: string }> {
  const bytes = sizeOf(input.data);
  if (bytes > MAX_BYTES) return { error: `That record is ${bytes.toLocaleString("en-US")} bytes; the limit is ${MAX_BYTES.toLocaleString("en-US")}.` };
  if (!input.data || typeof input.data !== "object") return { error: "Send the record as a JSON object in `data`." };
  const total = await countRecords(input.projectId);
  if (total >= MAX_RECORDS) return { error: `That project holds ${MAX_RECORDS} records, the limit. Delete some first.` };
  const row = { id: id("dr"), collection: (input.collection ?? "main").trim().slice(0, 40) || "main" };
  const rows = await query<{ id: string; collection: string; data: unknown; created_at: string; updated_at: string }>(
    `insert into ${t("data_records")} (id, project_id, collection, data) values ($1,$2,$3,$4::jsonb) returning id, collection, data, created_at, updated_at`,
    [row.id, input.projectId, row.collection, JSON.stringify(input.data)],
  ).catch(() => []);
  if (!rows.length) return { error: "The record could not be written." };
  return { record: { ...rows[0], data: typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data } };
}

export async function updateRecord(projectId: string, recordId: string, data: unknown): Promise<boolean> {
  if (sizeOf(data) > MAX_BYTES || !data || typeof data !== "object") return false;
  const rows = await query<{ id: string }>(
    `update ${t("data_records")} set data = $3::jsonb, updated_at = now() where project_id = $1 and id = $2 returning id`,
    [projectId, recordId, JSON.stringify(data)],
  ).catch(() => []);
  return rows.length > 0;
}

export async function deleteRecord(projectId: string, recordId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(`delete from ${t("data_records")} where project_id = $1 and id = $2 returning id`, [projectId, recordId]).catch(() => []);
  return rows.length > 0;
}

export async function readRecord(projectId: string, recordId: string): Promise<Record | null> {
  const rows = await query<{ id: string; collection: string; data: unknown; created_at: string; updated_at: string }>(
    `select id, collection, data, created_at, updated_at from ${t("data_records")} where project_id = $1 and id = $2 limit 1`,
    [projectId, recordId],
  ).catch(() => []);
  const row = rows[0];
  return row ? { ...row, data: typeof row.data === "string" ? JSON.parse(row.data) : row.data } : null;
}
