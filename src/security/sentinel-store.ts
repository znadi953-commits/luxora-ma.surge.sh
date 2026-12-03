/* SENTINEL — جهة الخادم : مثابرة الأحداث والحظر في قاعدة البيانات.
 * مستعمل من /api/sentinel/report (تقرير الـ proxy) ولوحة /sentinel.
 * إلا ما كانتش DB مهيأة، كلشي كيتجاوز بصمت — الحماية في الذاكرة كتبقى خدامة. */

import { dbConfigured, query, t } from "@/db";
import { notifyTelegram } from "@/router/telegram";

export type SentinelEventInput = {
  ip: string; kind: string; severity: string; score: number;
  detail: string; path: string; userAgent: string; blocked: boolean;
};

/* تنبيه Telegram : مرة وحدة كحد أقصى لكل IP+نوع كل 10 دقائق (بلا إغراق). */
const alerted = new Map<string, number>();
const ALERT_GAP_MS = 10 * 60 * 1000;

export async function recordSentinelEvent(e: SentinelEventInput): Promise<void> {
  if (dbConfigured()) {
    try {
      await query(
        `insert into ${t("sentinel_events")} (ip, kind, severity, score, detail, path, user_agent, blocked)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [e.ip.slice(0, 64), e.kind.slice(0, 40), e.severity.slice(0, 10), e.score,
         e.detail.slice(0, 300), e.path.slice(0, 300), e.userAgent.slice(0, 200), e.blocked],
      );
      if (e.blocked) {
        await query(
          `insert into ${t("sentinel_blocks")} (ip, reason, until) values ($1,$2, now() + interval '1 hour')
           on conflict (ip) do update set reason = excluded.reason, until = excluded.until`,
          [e.ip.slice(0, 64), `${e.kind}: ${e.detail}`.slice(0, 300)],
        );
      }
    } catch { /* الـ DB طاحت — الكشف في الذاكرة مازال خدام */ }
  }

  if (e.severity === "high" || e.blocked) {
    const key = `${e.ip}|${e.kind}`;
    const now = Date.now();
    if (now - (alerted.get(key) ?? 0) > ALERT_GAP_MS) {
      alerted.set(key, now);
      const emoji = e.blocked ? "⛔" : "🛡️";
      await notifyTelegram(
        `${emoji} SENTINEL — هجوم مكتشف على Luxora Studio\n` +
        `النوع: ${e.kind} (${e.severity})\nIP: ${e.ip}\nالمسار: ${e.path}\nالتفاصيل: ${e.detail}\n` +
        (e.blocked ? "الإجراء: تم حظر الـ IP لمدة ساعة. فكّ الحظر من /sentinel" : "الإجراء: سُجّل ورُاقب — الحظر عند تكرار المحاولات."),
      ).catch(() => null);
    }
  }
}

export type SentinelEventRow = {
  id: number; ip: string; kind: string; severity: string; score: number;
  detail: string; path: string; blocked: boolean; created_at: string;
};
export type SentinelBlockRow = { ip: string; reason: string; until: string };

export async function listSentinel(limit = 60): Promise<{ events: SentinelEventRow[]; blocks: SentinelBlockRow[] }> {
  if (!dbConfigured()) return { events: [], blocks: [] };
  try {
    const events = await query<SentinelEventRow>(
      `select id, ip, kind, severity, score, detail, path, blocked, created_at::text from ${t("sentinel_events")} order by created_at desc limit $1`, [limit]);
    const blocks = await query<SentinelBlockRow>(
      `select ip, reason, until::text from ${t("sentinel_blocks")} where until > now() order by created_at desc limit 50`);
    return { events, blocks };
  } catch { return { events: [], blocks: [] }; }
}

export async function unblockIp(ip: string): Promise<void> {
  if (!dbConfigured()) return;
  try { await query(`delete from ${t("sentinel_blocks")} where ip = $1`, [ip]); } catch { /* noop */ }
}
