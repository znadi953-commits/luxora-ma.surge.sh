/* SENTINEL — مفاتيح API ديال العملاء (2026-11-23).
 * المفتاح الكامل (sen_live_…) كيبان مرة وحدة : عند التسجيل أو التدوير.
 * في قاعدة البيانات كيتخزن غير SHA-256 ديالو + البادئة للعرض.
 * إلا تسرب مفتاح، العميل كيدوّرو من لوحته والمفتاح القديم كيموت فورًا. */

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { dbConfigured, one, query, t } from "@/db";

export const PLAN_QUOTAS: Record<string, { label: string; price: number; quota: number }> = {
  site: { label: "SENTINEL SITE", price: 99, quota: 10_000 },
  business: { label: "SENTINEL BUSINESS", price: 249, quota: 100_000 },
  company: { label: "SENTINEL COMPANY", price: 999, quota: 1_000_000 },
};

export type SentinelClient = {
  id: string; name: string; email: string; site: string; plan: string;
  key_prefix: string; active: boolean; created_at: string;
};

export function generateApiKey(): { full: string; hash: string; prefix: string } {
  const full = `sen_live_${randomBytes(24).toString("hex")}`;
  return { full, hash: hashKey(full), prefix: full.slice(0, 17) };
}

export function hashKey(full: string): string {
  return createHash("sha256").update(full.trim()).digest("hex");
}

export async function createClient(input: { name: string; email: string; site: string; plan: string }):
  Promise<{ client: SentinelClient; apiKey: string } | null> {
  if (!dbConfigured()) return null;
  const plan = PLAN_QUOTAS[input.plan] ? input.plan : "site";
  const key = generateApiKey();
  const id = randomUUID();
  try {
    const rows = await query<SentinelClient>(
      `insert into ${t("sentinel_clients")} (id, name, email, site, plan, key_hash, key_prefix)
       values ($1,$2,$3,$4,$5,$6,$7)
       returning id, name, email, site, plan, key_prefix, active, created_at::text`,
      [id, input.name.slice(0, 120), input.email.slice(0, 160), input.site.slice(0, 200), plan, key.hash, key.prefix],
    );
    return rows[0] ? { client: rows[0], apiKey: key.full } : null;
  } catch { return null; }
}

export async function clientByKey(full: string): Promise<SentinelClient | null> {
  if (!dbConfigured() || !full) return null;
  try {
    return await one<SentinelClient>(
      `select id, name, email, site, plan, key_prefix, active, created_at::text from ${t("sentinel_clients")} where key_hash = $1`,
      [hashKey(full)],
    );
  } catch { return null; }
}

export async function rotateKey(clientId: string): Promise<string | null> {
  if (!dbConfigured()) return null;
  const key = generateApiKey();
  try {
    await query(`update ${t("sentinel_clients")} set key_hash = $1, key_prefix = $2 where id = $3`, [key.hash, key.prefix, clientId]);
    return key.full;
  } catch { return null; }
}

export async function logCheck(clientId: string, e: { action: string; tool: string; score: number; ip: string; path: string }): Promise<void> {
  if (!dbConfigured()) return;
  try {
    await query(
      `insert into ${t("sentinel_checks")} (client_id, action, tool, score, ip, path) values ($1,$2,$3,$4,$5,$6)`,
      [clientId, e.action.slice(0, 20), e.tool.slice(0, 60), e.score, e.ip.slice(0, 64), e.path.slice(0, 300)],
    );
  } catch { /* تسجيل الاستعمال ما يعطلش الحكم */ }
}

export type UsageStats = {
  monthUsed: number; quota: number; total: number;
  byAction: { action: string; n: number }[];
  recent: { action: string; tool: string; score: number; ip: string; path: string; created_at: string }[];
};

export async function usageStats(client: SentinelClient): Promise<UsageStats> {
  const quota = PLAN_QUOTAS[client.plan]?.quota ?? 10_000;
  const empty: UsageStats = { monthUsed: 0, quota, total: 0, byAction: [], recent: [] };
  if (!dbConfigured()) return empty;
  try {
    const month = await one<{ n: number }>(
      `select count(*)::int as n from ${t("sentinel_checks")} where client_id = $1 and created_at >= date_trunc('month', now())`, [client.id]);
    const total = await one<{ n: number }>(
      `select count(*)::int as n from ${t("sentinel_checks")} where client_id = $1`, [client.id]);
    const byAction = await query<{ action: string; n: number }>(
      `select action, count(*)::int as n from ${t("sentinel_checks")} where client_id = $1 group by action order by n desc`, [client.id]);
    const recent = await query<UsageStats["recent"][number]>(
      `select action, tool, score, ip, path, created_at::text from ${t("sentinel_checks")} where client_id = $1 order by created_at desc limit 30`, [client.id]);
    return { monthUsed: month?.n ?? 0, quota, total: total?.n ?? 0, byAction, recent };
  } catch { return empty; }
}

export async function listClients(): Promise<(SentinelClient & { month_used: number })[]> {
  if (!dbConfigured()) return [];
  try {
    return await query(
      `select c.id, c.name, c.email, c.site, c.plan, c.key_prefix, c.active, c.created_at::text,
              (select count(*)::int from ${t("sentinel_checks")} k where k.client_id = c.id and k.created_at >= date_trunc('month', now())) as month_used
       from ${t("sentinel_clients")} c order by c.created_at desc limit 100`);
  } catch { return []; }
}

export async function setClientActive(id: string, active: boolean): Promise<void> {
  if (!dbConfigured()) return;
  try { await query(`update ${t("sentinel_clients")} set active = $1 where id = $2`, [active, id]); } catch { /* noop */ }
}
