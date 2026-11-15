import { randomBytes } from "node:crypto";

import { one, query, t } from "@/db";

/* Accounts and their token balance. Every change to a balance goes through one SQL statement
   that updates the user and writes the ledger row together, so two requests at once can never
   spend the same tokens twice. */

export type UserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  tokens: string | number;
  plan: string;
  plan_status: string | null;
  plan_renews_at: string | null;
  billing_provider: string | null;
  billing_customer: string | null;
  subscription_id: string | null;
  portal_url: string | null;
  role: string;
  banned: boolean;
  session_version: number;
  device_id: string | null;
  created_at: string;
  last_seen_at: string | null;
};

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  tokens: number;
  plan: string;
  planStatus: string | null;
  planRenewsAt: string | null;
  role: "user" | "admin";
  createdAt: string;
};

export function publicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    tokens: Number(row.tokens),
    plan: row.plan,
    planStatus: row.plan_status,
    planRenewsAt: row.plan_renews_at,
    role: row.role === "admin" ? "admin" : "user",
    createdAt: row.created_at,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailProblem(email: string): string | null {
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i.test(email)) return "Enter a valid e-mail address.";
  return null;
}

function newId(): string {
  return `u_${randomBytes(9).toString("base64url")}`;
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(/[,\s]+/)
    .map((email) => normalizeEmail(email))
    .filter(Boolean);
}

export async function getUserById(id: string): Promise<UserRow | null> {
  return one<UserRow>(`select * from ${t("users")} where id = $1`, [id]);
}

export async function getUserByEmail(email: string): Promise<UserRow | null> {
  return one<UserRow>(`select * from ${t("users")} where email = $1`, [normalizeEmail(email)]);
}

export async function createUser(input: {
  email: string;
  name: string;
  passwordHash: string;
  bonus: number;
  ip: string;
  /** the browser's device id, when it has one — an empty one is stored as null so a later
      sign-in can adopt it instead of minting a fresh library key every time */
  device: string | null;
}): Promise<UserRow | "taken"> {
  const email = normalizeEmail(input.email);
  const role = adminEmails().includes(email) ? "admin" : "user";
  try {
    const rows = await query<UserRow>(
      `with u as (
         insert into ${t("users")} (id, email, name, password_hash, tokens, role, signup_ip, signup_device, device_id, last_seen_at)
         values ($1, $2, $3, $4, $5, $6, $7, nullif($8, ''), nullif($8, ''), now())
         returning *
       ), l as (
         insert into ${t("ledger")} (user_id, delta, balance_after, kind, note)
         select id, tokens, tokens, 'bonus', 'Welcome bonus' from u where tokens > 0
       )
       select * from u`,
      [newId(), email, input.name.trim().slice(0, 80), input.passwordHash, Math.max(0, input.bonus), role, input.ip.slice(0, 64), (input.device ?? "").slice(0, 64)],
    );
    return rows[0] ?? "taken";
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return "taken";
    throw error;
  }
}

/** Takes tokens if the balance covers them. Returns the new balance, or null when it doesn't. */
export async function spendTokens(userId: string, amount: number, feature: string, note = ""): Promise<{ ok: true; balance: number } | { ok: false; balance: number }> {
  const cost = Math.max(0, Math.round(amount));
  const rows = await query<{ tokens: string }>(
    `with u as (
       update ${t("users")} set tokens = tokens - $2, last_seen_at = now()
       where id = $1 and tokens >= $2
       returning tokens
     ), l as (
       insert into ${t("ledger")} (user_id, delta, balance_after, kind, feature, note)
       select $1, -$2::bigint, tokens, 'spend', $3, $4 from u where $2 > 0
     )
     select tokens from u`,
    [userId, cost, feature, note.slice(0, 200)],
  );
  if (rows[0]) return { ok: true, balance: Number(rows[0].tokens) };
  const current = await one<{ tokens: string }>(`select tokens from ${t("users")} where id = $1`, [userId]);
  return { ok: false, balance: Number(current?.tokens ?? 0) };
}

/** Takes up to `amount` tokens (what is left when the balance is lower) — for a cost that is only
    known after the job ran, like a chat reply that turned into a website. */
export async function spendUpTo(userId: string, amount: number, feature: string, note = ""): Promise<number> {
  const cost = Math.max(0, Math.round(amount));
  const rows = await query<{ tokens: string }>(
    `with before as (select tokens from ${t("users")} where id = $1),
     u as (
       update ${t("users")} set tokens = tokens - least(tokens, $2)
       where id = $1
       returning tokens
     ), l as (
       insert into ${t("ledger")} (user_id, delta, balance_after, kind, feature, note)
       select $1, u.tokens - before.tokens, u.tokens, 'spend', $3, $4 from u, before where u.tokens <> before.tokens
     )
     select tokens from u`,
    [userId, cost, feature, note.slice(0, 200)],
  );
  return Number(rows[0]?.tokens ?? 0);
}

/** Adds tokens (purchase, plan renewal, refund of a failed job, admin gift…). */
export async function addTokens(userId: string, amount: number, kind: string, note = "", feature: string | null = null, ref: string | null = null): Promise<number | null> {
  const delta = Math.round(amount);
  const rows = await query<{ tokens: string }>(
    `with u as (
       update ${t("users")} set tokens = greatest(0, tokens + $2)
       where id = $1
       returning tokens
     ), l as (
       insert into ${t("ledger")} (user_id, delta, balance_after, kind, feature, note, ref)
       select $1, $2::bigint, tokens, $3, $4, $5, $6 from u where $2 <> 0
     )
     select tokens from u`,
    [userId, delta, kind, feature, note.slice(0, 200), ref],
  );
  return rows[0] ? Number(rows[0].tokens) : null;
}

export type LedgerRow = { id: string; delta: string; balance_after: string; kind: string; feature: string | null; note: string | null; created_at: string };

export async function ledgerFor(userId: string, limit = 50): Promise<LedgerRow[]> {
  return query<LedgerRow>(
    `select id, delta, balance_after, kind, feature, note, created_at from ${t("ledger")} where user_id = $1 order by created_at desc, id desc limit $2`,
    [userId, Math.min(200, Math.max(1, limit))],
  );
}

export async function setDeviceId(userId: string, deviceId: string): Promise<void> {
  await query(`update ${t("users")} set device_id = $2 where id = $1 and coalesce(device_id, '') = ''`, [userId, deviceId]);
}

export async function touchUser(userId: string): Promise<void> {
  await query(`update ${t("users")} set last_seen_at = now() where id = $1`, [userId]);
}

/* ----- Rate limits (sign-up / sign-in attempts) ----- */

/** Counts one attempt for a key; false when the limit for the window is reached. */
export async function allowAttempt(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await query<{ count: number }>(
    `insert into ${t("attempts")} (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (key) do update set
       count = case when ${t("attempts")}.reset_at < now() then 1 else ${t("attempts")}.count + 1 end,
       reset_at = case when ${t("attempts")}.reset_at < now() then now() + make_interval(secs => $2) else ${t("attempts")}.reset_at end
     returning count`,
    [key.slice(0, 200), windowSeconds],
  );
  return (rows[0]?.count ?? 0) <= limit;
}

/** How many attempts a key has already used in its current window. */
export async function usedAttempts(key: string): Promise<number> {
  const row = await one<{ count: number }>(`select count from ${t("attempts")} where key = $1 and reset_at > now()`, [key.slice(0, 200)]);
  const used = Number(row?.count ?? 0);
  return Number.isFinite(used) ? used : 0;
}

export async function signupsFromIp(ip: string, hours: number): Promise<number> {
  const row = await one<{ n: string }>(`select count(*) as n from ${t("users")} where signup_ip = $1 and created_at > now() - make_interval(hours => $2)`, [ip, hours]);
  return Number(row?.n ?? 0);
}

export async function signupsFromDevice(device: string): Promise<number> {
  const row = await one<{ n: string }>(`select count(*) as n from ${t("users")} where signup_device = $1`, [device]);
  return Number(row?.n ?? 0);
}

/* ----- Admin ----- */

export async function listUsers(search: string, limit = 50, offset = 0): Promise<{ users: UserRow[]; total: number }> {
  const like = `%${search.trim().toLowerCase()}%`;
  const users = await query<UserRow>(
    `select * from ${t("users")} where ($1 = '%%' or email like $1 or lower(name) like $1 or id = $4) order by created_at desc limit $2 offset $3`,
    [like, Math.min(200, limit), Math.max(0, offset), search.trim()],
  );
  const total = await one<{ n: string }>(`select count(*) as n from ${t("users")} where ($1 = '%%' or email like $1 or lower(name) like $1 or id = $2)`, [like, search.trim()]);
  return { users, total: Number(total?.n ?? 0) };
}

export async function updateUserAdmin(userId: string, change: { role?: "user" | "admin"; banned?: boolean; passwordHash?: string; signOut?: boolean }): Promise<void> {
  if (change.role) await query(`update ${t("users")} set role = $2 where id = $1`, [userId, change.role]);
  if (typeof change.banned === "boolean") await query(`update ${t("users")} set banned = $2, session_version = session_version + 1 where id = $1`, [userId, change.banned]);
  if (change.passwordHash) await query(`update ${t("users")} set password_hash = $2, session_version = session_version + 1 where id = $1`, [userId, change.passwordHash]);
  if (change.signOut) await query(`update ${t("users")} set session_version = session_version + 1 where id = $1`, [userId]);
}

export async function setPasswordHash(userId: string, passwordHash: string): Promise<number> {
  const row = await one<{ session_version: number }>(
    `update ${t("users")} set password_hash = $2, session_version = session_version + 1 where id = $1 returning session_version`,
    [userId, passwordHash],
  );
  return row?.session_version ?? 1;
}

export async function stats(): Promise<{ users: number; newToday: number; activeToday: number; tokensSpentToday: number; revenueCents30d: number; paying: number }> {
  const row = await one<Record<string, string>>(
    `select
       (select count(*) from ${t("users")}) as users,
       (select count(*) from ${t("users")} where created_at > now() - interval '1 day') as new_today,
       (select count(*) from ${t("users")} where last_seen_at > now() - interval '1 day') as active_today,
       (select coalesce(-sum(delta), 0) from ${t("ledger")} where kind = 'spend' and created_at > now() - interval '1 day') as spent_today,
       (select coalesce(sum(amount_cents), 0) from ${t("payments")} where status = 'paid' and created_at > now() - interval '30 days') as revenue_30d,
       (select count(*) from ${t("users")} where plan <> 'free' and plan_status in ('active', 'on_trial', 'trialing', 'past_due')) as paying`,
  );
  return {
    users: Number(row?.users ?? 0),
    newToday: Number(row?.new_today ?? 0),
    activeToday: Number(row?.active_today ?? 0),
    tokensSpentToday: Number(row?.spent_today ?? 0),
    revenueCents30d: Number(row?.revenue_30d ?? 0),
    paying: Number(row?.paying ?? 0),
  };
}
