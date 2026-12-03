/* التقرير الأسبوعي للاكتشافات (2026-11-23، طلب المالك « OUI ») : الوكيل
 * يجمع شنو تعلم وشنو لاحظ وشنو اقترح — ويرسلو لـ Telegram ديال المالك
 * مع أزرار موافقة. القاعدة الصارمة: حتى درس ما كيتطبق بلا ضغطة المالك
 * (هنا أو في /chat-quality)؛ التقرير كيلخص فقط. */

import { dbConfigured, query, t } from "@/db";
import { listExamRuns, regressionsBetween } from "@/router/chat-exams";
import { listRevisionCards, type RevisionCard } from "@/router/chat-revisions";
import { sendTelegramKeyboard } from "./bot";

export type WeeklyReport = { text: string; pending: RevisionCard[] };

export async function buildWeeklyReport(): Promise<WeeklyReport> {
  const lines: string[] = ["🧠 تقرير الاكتشافات الأسبوعي — Luxora", ""];
  let pending: RevisionCard[] = [];

  /* 1) بطاقات مراجعة كتسنّى القرار */
  try {
    const cards = await listRevisionCards(30);
    pending = cards.filter((c) => c.status === "proposée");
    lines.push(`📝 دروس مقترحة كتسنّى قرارك: ${pending.length}`);
    for (const c of pending.slice(0, 5)) lines.push(`  #${c.id} — ${c.title} : ${c.lesson.slice(0, 120)}`);
    if (pending.length > 5) lines.push(`  …و${pending.length - 5} أخرى في /chat-quality`);
  } catch { lines.push("📝 الدروس المقترحة: (قاعدة البيانات ما جاوباتش)"); }

  /* 2) شنو تسجل في سجل الجودة هاد الأسبوع */
  if (dbConfigured()) {
    try {
      const rows = await query<{ kind: string; n: number }>(
        `select kind, count(*)::int as n from ${t("chat_quality_log")} where created_at >= now() - interval '7 days' group by kind order by n desc`);
      const total = rows.reduce((a, r) => a + r.n, 0);
      lines.push(`\n🔎 ملاحظات الجودة (7 أيام): ${total}${rows.length ? ` — ${rows.map((r) => `${r.kind}: ${r.n}`).join(" · ")}` : ""}`);
    } catch { /* ignore */ }

    /* 3) مهارات تعلمها الوكلاء */
    try {
      const skills = await query<{ title: string; uses: number; wins: number; created_at: string }>(
        `select title, uses, wins, created_at::text from ${t("learned_skills")} order by created_at desc limit 5`);
      const fresh = skills.filter((s) => Date.now() - new Date(s.created_at).getTime() < 7 * 86_400_000);
      lines.push(`\n🎓 مهارات متعلمة: ${fresh.length} جديدة هاد الأسبوع${skills.length ? ` — آخرها: ${skills.slice(0, 3).map((s) => `«${s.title}» (${s.wins}/${s.uses} نجاح)`).join("، ")}` : ""}`);
    } catch { lines.push("\n🎓 المهارات المتعلمة: (لا بيانات)"); }

    /* 4) هجمات SENTINEL */
    try {
      const [row] = await query<{ n: number }>(
        `select count(*)::int as n from ${t("sentinel_events")} where created_at >= now() - interval '7 days'`);
      lines.push(`\n🛡️ هجمات SENTINEL (7 أيام): ${row?.n ?? 0}`);
    } catch { /* ignore */ }
  }

  /* 5) الامتحان والتراجعات */
  try {
    const runs = await listExamRuns(2);
    if (runs.length) {
      const [current, previous] = runs;
      const regressions = regressionsBetween(previous ?? null, current);
      lines.push(`\n🏆 آخر امتحان: ${current.score}/${current.total}${regressions.length ? `\n⚠️ تراجعات: ${regressions.slice(0, 4).map((r) => r.id).join("، ")}` : "\n✔️ حتى تراجع ما تكتشف"}`);
    }
  } catch { lines.push("\n🏆 الامتحان: (لا بيانات)"); }

  lines.push("\nالأزرار تحت كل درس مقترح: ✅ كيخليه قانون عند الوكلاء، ❌ كيرميه. بلا ضغطتك ما كيتبدل والو.");
  return { text: lines.join("\n").slice(0, 3900), pending };
}

export async function sendWeeklyReport(chatId: string): Promise<{ sent: boolean; pending: number }> {
  const { text, pending } = await buildWeeklyReport();
  const buttons: { text: string; callback_data: string }[][] = pending.slice(0, 5).map((c) => [
    { text: `✅ #${c.id} ${c.title.slice(0, 18)}`, callback_data: `apply:${c.id}` },
    { text: `❌ #${c.id}`, callback_data: `reject:${c.id}` },
  ]);
  if (pending.length > 1) buttons.push([{ text: `✅ طبّق الكل (${pending.length})`, callback_data: "apply_all" }]);
  await sendTelegramKeyboard(chatId, text, buttons);
  return { sent: true, pending: pending.length };
}
