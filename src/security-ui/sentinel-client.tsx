"use client";

import { useCallback, useEffect, useState } from "react";

import "./sentinel.css";

type Ev = { id: number; ip: string; kind: string; severity: string; score: number; detail: string; path: string; blocked: boolean; created_at: string };
type Block = { ip: string; reason: string; until: string };
type Client = { id: string; name: string; email: string; site: string; plan: string; key_prefix: string; active: boolean; created_at: string; month_used: number };

const KIND_AR: Record<string, string> = {
  sqli: "حقن SQL", xss: "XSS", traversal: "عبور مسارات", cmd: "حقن أوامر",
  probe: "بحث عن ملفات حساسة", scanner: "ماسح آلي", bruteforce: "تخمين كلمات سر", honeypot: "لمس المصيدة",
};

export function SentinelClient() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const r = await fetch("/api/sentinel").catch(() => null);
    if (r?.ok) {
      const data = (await r.json()) as { events: Ev[]; blocks: Block[]; clients?: Client[] };
      setEvents(data.events); setBlocks(data.blocks); setClients(data.clients ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const unblock = async (ip: string) => {
    const r = await fetch("/api/sentinel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "unblock", ip }) });
    setMsg(r.ok ? `✅ فكّيت حظر ${ip} من قاعدة البيانات (حظر الذاكرة يسالي تلقائيًا في ساعة كحد أقصى).` : "❌ وقع مشكل.");
    void load();
  };

  const simulate = async () => {
    setMsg("⏳ كنطلق هجوم محاكاة على المصيدة…");
    await fetch("/.env?sentinel=self-test").catch(() => null);
    await fetch("/chat?q=1%27%20OR%201%3D1--").catch(() => null);
    setMsg("✅ سالات المحاكاة — حدّث اللائحة بعد ثواني وغادي تشوف الأحداث (وغادي يوصلك تنبيه Telegram إذا كان الهجوم عالي الخطورة).");
    setTimeout(() => void load(), 2500);
  };

  return (
    <div className="sen">
      <header className="sen-head">
        <h1>🛡️ SENTINEL <span>الوكيل الدفاعي</span></h1>
        <p>كيكتشف محاولات الاختراق على موقعك (حقن SQL/XSS، ماسحات، تخمين كلمات السر، ملفات حساسة)، كيسجل الأدلة، كينبهك في Telegram، وكيحظر المهاجم ساعة بعد تجاوز العتبة. <b>دفاعي فقط — ما كيهجم على حد.</b></p>
        <div className="sen-actions">
          <button type="button" onClick={simulate}>🧪 جرّب محاكاة هجوم</button>
          <button type="button" onClick={() => void load()}>↻ حدّث</button>
        </div>
        {msg && <p className="sen-msg">{msg}</p>}
      </header>

      <section className="sen-box">
        <h2>⛔ محظورون دابا ({blocks.length})</h2>
        {blocks.length === 0 && <p className="sen-empty">حتى واحد محظور دابا.</p>}
        {blocks.map((b) => (
          <div key={b.ip} className="sen-row">
            <code>{b.ip}</code><span>{b.reason}</span><small>حتى {b.until.slice(0, 19).replace("T", " ")}</small>
            <button type="button" onClick={() => void unblock(b.ip)}>فكّ الحظر</button>
          </div>
        ))}
      </section>

      <section className="sen-box">
        <h2>👥 عملاء الخدمة ({clients.length})</h2>
        {clients.length === 0 && <p className="sen-empty">حتى عميل مسجل باقي — صفحة التسجيل: /sentinel-register</p>}
        {clients.map((c) => (
          <div key={c.id} className="sen-row">
            <b>{c.name}</b><span>{c.site}</span><span className="sen-path">{c.email}</span>
            <span>{c.plan} · {c.month_used} فحص هاد الشهر</span>
            <small>{c.key_prefix}… · {c.created_at.slice(0, 10)}</small>
            <button type="button" onClick={async () => {
              await fetch("/api/sentinel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "set_client_active", id: c.id, active: !c.active }) });
              void load();
            }}>{c.active ? "⏸️ أوقف" : "▶️ فعّل"}</button>
          </div>
        ))}
      </section>

      <section className="sen-box">
        <h2>📋 آخر الهجمات المكتشفة ({events.length})</h2>
        {loading && <p className="sen-empty">كنحمّل…</p>}
        {!loading && events.length === 0 && <p className="sen-empty">حتى هجوم مسجل باقي. جرّب « محاكاة هجوم » باش تتحقق أن المنظومة خدامة.</p>}
        {events.map((e) => (
          <div key={e.id} className={`sen-row sev-${e.severity}`}>
            <span className="sen-sev">{e.severity === "high" ? "🔴" : e.severity === "medium" ? "🟠" : "🟢"}</span>
            <code>{e.ip || "—"}</code>
            <b>{KIND_AR[e.kind] ?? e.kind}</b>
            <span className="sen-path">{e.path}</span>
            <small>{e.created_at.slice(0, 19).replace("T", " ")}{e.blocked ? " · ⛔ حُظر" : ""}</small>
          </div>
        ))}
      </section>

      <p className="sen-note">حدود صريحة: الحظر في ذاكرة كل خادم (ساعة كحد أقصى) والسجل في قاعدة البيانات. الحواسيب والسيرفرات الأخرى عندهم سكريبتات مرافقة في <code>tools/sentinel/</code> داخل المشروع — قراءتها وتنبيه فقط، بلا أي رد هجومي.</p>
    </div>
  );
}
