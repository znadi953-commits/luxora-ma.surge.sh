import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

import { one, query, t } from "@/db";

import { deliveryPayload, safeWebhook, type Channel, type ChannelKind, type Post } from "./schedule";

/* Where the queue lives: Neon Postgres, the same database as the accounts.
 *
 * Two rules shaped this file:
 *   · a webhook URL is a password. Discord and Slack both say so. It is therefore sealed with
 *     AES-256-GCM under AUTH_SECRET before it touches a row, and the site only ever shows the host
 *     back — enough to recognise which channel it is, useless to anyone reading the page.
 *   · a cron call has no session. The wake-up call therefore carries one token per account, which
 *     can be rotated from the page the moment it leaks, and which only reaches that account's rows. */

function key(): Buffer {
  const secret = process.env.AUTH_SECRET?.trim() || process.env.ROUTER_SECRET?.trim() || "";
  if (!secret) throw new Error("AUTH_SECRET is not set, so the queue cannot seal a webhook.");
  return createHash("sha256").update(`zin-publish:${secret}`).digest();
}

function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function unseal<T>(sealed: string): T | null {
  try {
    const raw = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

const TOKEN_KEY = (id: string) => `pubtoken:${id}`;

/** One token per account, created the first time the page asks for it. */
export async function cronToken(userId: string): Promise<string> {
  const row = await one<{ value: { token?: string } }>(`select value from ${t("settings")} where key = $1`, [TOKEN_KEY(userId)]);
  const existing = row?.value?.token;
  if (existing) return existing;
  const token = randomBytes(24).toString("hex");
  await query(`insert into ${t("settings")} (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = $2::jsonb, updated_at = now()`, [
    TOKEN_KEY(userId),
    JSON.stringify({ token }),
  ]);
  return token;
}

export async function rotateToken(userId: string): Promise<string> {
  const token = randomBytes(24).toString("hex");
  await query(`insert into ${t("settings")} (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = $2::jsonb, updated_at = now()`, [
    TOKEN_KEY(userId),
    JSON.stringify({ token }),
  ]);
  return token;
}

/** The account a token belongs to, in constant time, or null. */
export async function userForToken(token: string): Promise<string | null> {
  const clean = (token ?? "").trim();
  if (clean.length < 16) return null;
  const rows = await query<{ key: string; value: { token?: string } }>(`select key, value from ${t("settings")} where key like 'pubtoken:%'`);
  for (const row of rows) {
    const stored = row.value?.token ?? "";
    if (stored.length !== clean.length) continue;
    if (timingSafeEqual(Buffer.from(stored), Buffer.from(clean))) return row.key.slice("pubtoken:".length);
  }
  return null;
}

/* ── channels ─────────────────────────────────────────────────────────────── */

export async function addChannel(
  userId: string,
  input: { kind: ChannelKind; label: string; url: string; chatId?: string },
): Promise<Channel> {
  const check = safeWebhook(input.url);
  if (!check.ok) throw new Error(check.why);
  const id = randomUUID();
  const label = (input.label || "").trim().slice(0, 60) || check.host;
  await query(
    `insert into ${t("pub_channels")} (id, user_id, kind, label, sealed, host, active) values ($1, $2, $3, $4, $5, $6, true)`,
    [id, userId, input.kind, label, seal({ url: input.url.trim(), chatId: input.chatId?.trim() || "" }), check.host],
  );
  return { id, kind: input.kind, label, host: check.host, active: true, createdAt: new Date().toISOString() };
}

export async function listChannels(userId: string): Promise<Channel[]> {
  const rows = await query<{ id: string; kind: ChannelKind; label: string; host: string; active: boolean; created_at: string }>(
    `select id, kind, label, host, active, created_at from ${t("pub_channels")} where user_id = $1 order by created_at desc`,
    [userId],
  );
  return rows.map((row) => ({ id: row.id, kind: row.kind, label: row.label, host: row.host, active: row.active, createdAt: row.created_at }));
}

export async function removeChannel(userId: string, id: string): Promise<void> {
  await query(`delete from ${t("pub_channels")} where id = $1 and user_id = $2`, [id, userId]);
  await query(`update ${t("pub_posts")} set status = 'cancelled' where channel_id = $1 and user_id = $2 and status = 'queued'`, [id, userId]);
}

async function channelSecret(channelId: string): Promise<{ kind: ChannelKind; url: string; chatId: string } | null> {
  const row = await one<{ kind: ChannelKind; sealed: string }>(`select kind, sealed from ${t("pub_channels")} where id = $1`, [channelId]);
  if (!row) return null;
  const secret = unseal<{ url: string; chatId?: string }>(row.sealed);
  if (!secret?.url) return null;
  return { kind: row.kind, url: secret.url, chatId: secret.chatId ?? "" };
}

/* ── posts ────────────────────────────────────────────────────────────────── */

export async function addPost(
  userId: string,
  input: { channelId: string; body: string; dueAt: number; imageUrl?: string },
): Promise<string> {
  const channel = await one<{ label: string }>(`select label from ${t("pub_channels")} where id = $1 and user_id = $2`, [input.channelId, userId]);
  if (!channel) throw new Error("Pick a channel first.");
  const body = (input.body ?? "").trim();
  if (body.length < 2) throw new Error("Write what to post — two characters is a start, but say something.");
  const id = randomUUID();
  await query(
    `insert into ${t("pub_posts")} (id, user_id, channel_id, body, image_url, due_at, status) values ($1, $2, $3, $4, $5, to_timestamp($6 / 1000.0), 'queued')`,
    [id, userId, input.channelId, body.slice(0, 8000), (input.imageUrl ?? "").trim().slice(0, 800), String(input.dueAt)],
  );
  return id;
}

export async function listPosts(userId: string, limit = 50): Promise<Post[]> {
  const rows = await query<{
    id: string;
    channel_id: string;
    channel_label: string | null;
    kind: ChannelKind;
    body: string;
    image_url: string;
    due_at: string;
    status: Post["status"];
    attempts: number;
    last_error: string;
    sent_at: string | null;
  }>(
    `select p.id, p.channel_id, c.label as channel_label, c.kind, p.body, p.image_url, p.due_at, p.status, p.attempts, p.last_error, p.sent_at
       from ${t("pub_posts")} p left join ${t("pub_channels")} c on c.id = p.channel_id
      where p.user_id = $1 order by p.due_at desc limit $2`,
    [userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    channelId: row.channel_id,
    channelLabel: row.channel_label ?? "(deleted channel)",
    kind: row.kind ?? "webhook",
    body: row.body,
    imageUrl: row.image_url,
    dueAt: row.due_at,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    sentAt: row.sent_at,
  }));
}

export async function cancelPost(userId: string, id: string): Promise<void> {
  await query(`delete from ${t("pub_posts")} where id = $1 and user_id = $2 and status in ('queued', 'failed')`, [id, userId]);
}

/* ── the wake-up call ─────────────────────────────────────────────────────── */

type Claimed = { id: string; user_id: string; channel_id: string; body: string; image_url: string; attempts: number };

/**
 * Take the rows that are due — in one statement, with FOR UPDATE SKIP LOCKED, so two crons firing
 * at the same minute cannot send the same post twice.
 */
export async function claimDue(userId: string, limit = 10): Promise<Claimed[]> {
  return query<Claimed>(
    `update ${t("pub_posts")} set status = 'sending', attempts = attempts + 1
       where id in (
         select id from ${t("pub_posts")}
          where user_id = $1 and status = 'queued' and due_at <= now()
          order by due_at asc
          limit $2
          for update skip locked
       )
       returning id, user_id, channel_id, body, image_url, attempts`,
    [userId, limit],
  );
}

export type DeliveryResult = { postId: string; status: "sent" | "failed"; httpStatus: number; error: string; ms: number };

/** How many rows are due, without touching them — what the dry run answers. */
export async function countDue(userId: string): Promise<number> {
  const row = await one<{ n: string }>(`select count(*)::text as n from ${t("pub_posts")} where user_id = $1 and status = 'queued' and due_at <= now()`, [userId]);
  return Number(row?.n ?? 0);
}

/** Deliver one claimed row, and say exactly what the far end answered. */
export async function deliver(post: Claimed): Promise<DeliveryResult> {
  const started = Date.now();
  const secret = await channelSecret(post.channel_id);
  if (!secret) {
    await finish(post.id, "failed", 0, "The channel was deleted before the post went out.");
    return { postId: post.id, status: "failed", httpStatus: 0, error: "channel missing", ms: Date.now() - started };
  }
  const payload = deliveryPayload(secret.kind, { url: secret.url, chatId: secret.chatId }, { body: post.body, imageUrl: post.image_url });
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const response = await fetch(payload.url, {
      method: "POST",
      headers: { "content-type": payload.contentType, "user-agent": "Zin-scheduler/1.0", "x-zin-sink": signBody(payload.body) },
      body: payload.body,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const ms = Date.now() - started;
    if (!response.ok) {
      const text = (await response.text().catch(() => "")).slice(0, 200);
      const error = `The far end answered ${response.status}${text ? ` — ${text}` : ""}`;
      await finish(post.id, "failed", response.status, error, ms);
      return { postId: post.id, status: "failed", httpStatus: response.status, error, ms };
    }
    await finish(post.id, "sent", response.status, "", ms);
    return { postId: post.id, status: "sent", httpStatus: response.status, error: "", ms };
  } catch (caught) {
    const ms = Date.now() - started;
    const error = caught instanceof Error ? caught.message : String(caught);
    await finish(post.id, "failed", 0, error.slice(0, 200), ms);
    return { postId: post.id, status: "failed", httpStatus: 0, error, ms };
  }
}

async function finish(postId: string, status: "sent" | "failed", httpStatus: number, error: string, ms = 0): Promise<void> {
  await query(
    `update ${t("pub_posts")} set status = $2, last_error = $3, sent_at = case when $2 = 'sent' then now() else sent_at end where id = $1`,
    [postId, status, error],
  );
  await query(`insert into ${t("pub_deliveries")} (id, post_id, status, http_status, error, ms) values ($1, $2, $3, $4, $5, $6)`, [
    randomUUID(),
    postId,
    status,
    httpStatus,
    error.slice(0, 300),
    ms,
  ]);
}

/** A post stuck in "sending" (the function died mid-delivery) is released after ten minutes. */
export async function releaseStuck(userId: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `update ${t("pub_posts")} set status = 'failed', last_error = 'The delivery was interrupted; it can be queued again.'
      where user_id = $1 and status = 'sending' and due_at < now() - interval '10 minutes' returning id`,
    [userId],
  );
  return rows.length;
}

export async function recentDeliveries(userId: string, limit = 8): Promise<{ status: string; httpStatus: number; error: string; ms: number; at: string; body: string }[]> {
  const rows = await query<{ status: string; http_status: number; error: string; ms: number; created_at: string; body: string }>(
    `select d.status, d.http_status, d.error, d.ms, d.created_at, p.body
       from ${t("pub_deliveries")} d join ${t("pub_posts")} p on p.id = d.post_id
      where p.user_id = $1 order by d.created_at desc limit $2`,
    [userId, limit],
  );
  return rows.map((row) => ({ status: row.status, httpStatus: row.http_status, error: row.error, ms: row.ms, at: row.created_at, body: row.body.slice(0, 80) }));
}

/** The test pipe: a post aimed at Zin's own sink, delivered through the same code as a real one. */
export async function testPipe(userId: string, origin: string): Promise<{ channel: Channel; result: DeliveryResult }> {
  const url = `${origin.replace(/\/+$/, "")}/api/publish/sink`;
  const channel = await addChannel(userId, { kind: "sink", label: "Test pipe (Zin's own sink)", url });
  await addPost(userId, { channelId: channel.id, body: "Test pipe: if this line comes back, the queue can deliver.", dueAt: Date.now() });
  const claimed = await claimDue(userId, 1);
  const post = claimed[0];
  if (!post) throw new Error("The test post was not claimed — the queue is not reading its own rows.");
  const result = await deliver(post);
  return { channel, result };
}

/** Everything the page needs, in one round trip. */
export async function queueView(userId: string, origin: string) {
  const [channels, posts, token, deliveries] = await Promise.all([
    listChannels(userId),
    listPosts(userId),
    cronToken(userId),
    recentDeliveries(userId),
  ]);
  return { channels, posts, token, deliveries, origin };
}

/** The sink is public (a cron cannot carry a session), so it proves the caller with a signature. */
export function signBody(body: string): string {
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? ""}:${body}`)
    .digest("hex");
}
