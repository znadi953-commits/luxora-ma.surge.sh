import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/* The app's database: Neon Postgres (free plan, added from the Vercel Marketplace, which sets
   DATABASE_URL). Accounts, token balances, the token ledger, payments and the admin settings
   live here. Queries go over HTTPS (no connection pool to manage on serverless).
   DB_SCHEMA keeps local tests apart from production ("dev" locally, "public" on Vercel). */

let client: NeonQueryFunction<false, false> | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function db(): NeonQueryFunction<false, false> {
  if (client) return client;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("The database is not connected (DATABASE_URL is missing).");
  client = neon(url);
  return client;
}

const SCHEMA = (process.env.DB_SCHEMA?.trim() || "public").replace(/[^a-z0-9_]/gi, "") || "public";

/** A table name qualified with the schema. */
export function t(
  name:
    | "users"
    | "ledger"
    | "payments"
    | "settings"
    | "attempts"
    | "plans"
    | "assets"
    | "agent_runs"
    | "mind_notes"
    | "ctx_docs"
    | "ctx_chunks"
    | "custom_tools",
): string {
  return `"${SCHEMA}".${name}`;
}

const MIGRATIONS = [
  `create schema if not exists "${SCHEMA}"`,
  `create table if not exists ${t("users")} (
     id text primary key,
     email text not null unique,
     name text not null default '',
     password_hash text not null,
     tokens bigint not null default 0,
     plan text not null default 'free',
     plan_status text,
     plan_renews_at timestamptz,
     billing_provider text,
     billing_customer text,
     subscription_id text,
     portal_url text,
     role text not null default 'user',
     banned boolean not null default false,
     session_version integer not null default 1,
     signup_ip text,
     signup_device text,
     device_id text,
     created_at timestamptz not null default now(),
     last_seen_at timestamptz
   )`,
  `create index if not exists users_signup_ip on ${t("users")} (signup_ip, created_at)`,
  `create table if not exists ${t("ledger")} (
     id bigserial primary key,
     user_id text not null references ${t("users")}(id) on delete cascade,
     delta bigint not null,
     balance_after bigint not null,
     kind text not null,
     feature text,
     note text,
     ref text,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ledger_user on ${t("ledger")} (user_id, created_at desc)`,
  `create table if not exists ${t("payments")} (
     id text primary key,
     user_id text references ${t("users")}(id) on delete set null,
     provider text not null,
     kind text not null,
     product text,
     amount_cents integer,
     currency text,
     tokens bigint not null default 0,
     status text not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists payments_user on ${t("payments")} (user_id, created_at desc)`,
  `create table if not exists ${t("settings")} (
     key text primary key,
     value jsonb not null,
     updated_at timestamptz not null default now()
   )`,
  `create table if not exists ${t("attempts")} (
     key text primary key,
     count integer not null default 0,
     reset_at timestamptz not null
   )`,
  /* task_plan: a job that spans more turns than one context can hold. Steps live as JSON so the
     agent can move one forward without rewriting the rest. */
  `create table if not exists ${t("plans")} (
     id text primary key,
     user_id text not null,
     goal text not null,
     status text not null default 'open',
     steps jsonb not null default '[]'::jsonb,
     note text not null default '',
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists plans_user on ${t("plans")} (user_id, updated_at desc)`,
  /* gallery: one index of everything a device made (images, video, decks, films, vaults), so the
     library can be read as a list instead of guessed from blob pathnames. */
  `create table if not exists ${t("assets")} (
     id text primary key,
     device_id text not null,
     kind text not null,
     title text not null default '',
     url text not null default '',
     meta jsonb not null default '{}'::jsonb,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists assets_device on ${t("assets")} (device_id, created_at desc)`,
  `create index if not exists assets_bytes on ${t("assets")} (device_id, kind, created_at desc)`,
  /* checkpoints: one row per agent run — the prompt, the tools it used in order,
     the answer it ended on — so the work can be read back months later */
  `create table if not exists ${t("agent_runs")} (
     id text primary key,
     user_id text not null,
     device_id text not null default '',
     prompt text not null,
     answer text not null default '',
     steps jsonb not null default '[]'::jsonb,
     ms int not null default 0,
     model text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists agent_runs_user on ${t("agent_runs")} (user_id, created_at desc)`,
  /* what the user taught the agent in the chat: their formation, their rules, their
     facts. Kept per account, read back by /api/mind and injected into every run. */
  `create table if not exists ${t("mind_notes")} (
     id text primary key,
     user_id text not null,
     device_id text not null default '',
     title text not null,
     body text not null,
     source text not null default 'chat',
     tags text[] not null default '{}',
     hash text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists mind_notes_user on ${t("mind_notes")} (user_id, created_at desc)`,
  `create index if not exists mind_notes_hash on ${t("mind_notes")} (user_id, hash)`,
  /* A long document the account asked the agent to read whole: a book, a codebase dump,
     a set of pages. The document is kept once, cut into chunks, and every question is
     answered from the chunks that match — so a 300k-character source is readable in a
     window of 8k, with the coverage reported instead of hidden. */
  `create table if not exists ${t("ctx_docs")} (
     id text primary key,
     user_id text not null,
     title text not null,
     source text not null default 'paste',
     chars integer not null default 0,
     tokens integer not null default 0,
     chunks integer not null default 0,
     hash text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ctx_docs_user on ${t("ctx_docs")} (user_id, created_at desc)`,
  `create table if not exists ${t("ctx_chunks")} (
     id text primary key,
     doc_id text not null,
     user_id text not null,
     seq integer not null default 0,
     heading text not null default '',
     body text not null,
     tokens integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ctx_chunks_doc on ${t("ctx_chunks")} (doc_id, seq)`,
  `create index if not exists ctx_chunks_user on ${t("ctx_chunks")} (user_id)`,
  /* Tools the agent wrote for itself during a job, tested before they were kept. They are
     ordinary rows: the account can read them, run them again, and delete them. */
  `create table if not exists ${t("custom_tools")} (
     id text primary key,
     user_id text not null,
     name text not null,
     description text not null default '',
     params text not null default '{}',
     code text not null,
     sample text not null default '',
     uses integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists custom_tools_user on ${t("custom_tools")} (user_id, created_at desc)`,
];

let ready: Promise<void> | null = null;

async function migrate(): Promise<void> {
  const sql = db();
  /* one HTTP round trip for all the "if not exists" statements */
  await sql.transaction(MIGRATIONS.map((statement) => sql.query(statement)));
}

/** Creates the tables once per server instance (cheap "if not exists" statements). Two cold
    instances racing on the very first run can collide on a CREATE: the second one just retries. */
export function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    try {
      await migrate();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await migrate();
    }
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Runs one parameterised statement ($1, $2…) after making sure the tables exist. */
export async function query<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row[]> {
  await ensureSchema();
  return (await db().query(text, params)) as Row[];
}

export async function one<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row | null> {
  const rows = await query<Row>(text, params);
  return rows[0] ?? null;
}
