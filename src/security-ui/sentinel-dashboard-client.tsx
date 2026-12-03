"use client";

import { useCallback, useEffect, useState } from "react";

import "./sentinel.css";

type UsageData = {
  client: { name: string; site: string; planLabel: string; priceMAD: number; prefix: string; active: boolean; since: string };
  usage: { monthUsed: number; quota: number; total: number; byAction: { action: string; n: number }[]; recent: { action: string; tool: string; score: number; ip: string; path: string; created_at: string }[] };
};

const ACTION_AR: Record<string, string> = { allow: "✅ داز", tarpit: "🐌 تبطّأ", block: "⛔ تحظر", decoy: "🎣 مصيدة" };

export function SentinelDashboardClient() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<UsageData | null>(null);
  const [err, setErr] = useState("");
  const [newKey, setNewKey] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (k: string) => {
    if (!k.trim()) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/sentinel/usage", { headers: { "x-api-key": k.trim() } }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as UsageData & { error?: string } | null;
    setBusy(false);
    if (r?.ok && d?.client) {
      setData(d);
      try { localStorage.setItem("sentinel.apiKey", k.trim()); } catch { /* ignore */ }
    } else { setData(null); setErr(d?.error ?? "مفتاح غير صحيح."); }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sentinel.apiKey") ?? "";
      if (saved) { setKey(saved); void load(saved); }
    } catch { /* ignore */ }
  }, [load]);

  const rotate = async () => {
    if (!confirm("غادي يدور المفتاح: القديم غادي يموت فورًا. متأكد؟")) return;
    const r = await fetch("/api/sentinel/rotate", { method: "POST", headers: { "x-api-key": key } }).catch(() => null);
    const d = (await r?.json().catch(() => null)) as { apiKey?: string; error?: string } | null;
    if (r?.ok && d?.apiKey) {
      setNewKey(d.apiKey); setKey(d.apiKey);
      try { localStorage.setItem("sentinel.apiKey", d.apiKey); } catch { /* ignore */ }
      void load(d.apiKey);
    } else setErr(d?.error ?? "تعذر التدوير.");
  };

  const pct = data ? Math.min(100, Math.round((data.usage.monthUsed / Math.max(1, data.usage.quota)) * 100)) : 0;

  return (
    <div className="sen">
      <h1>📊 لوحة SENTINEL <span>استعمالك وهجمات موقعك</span></h1>
      <form className="sen-keyform" onSubmit={(e) => { e.preventDefault(); void load(key); }}>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sen_live_…" aria-label="مفتاح API" />
        <button type="submit" disabled={busy}>{busy ? "…" : "افتح اللوحة"}</button>
      </form>
      {err && <p className="sen-err">{err}</p>}

      {newKey && (
        <div className="sen-keybox sen-keybox--new">
          <div><b>🔑 مفتاحك الجديد (مرة وحدة!):</b><code>{newKey}</code></div>
          <button type="button" onClick={() => void navigator.clipboard?.writeText(newKey)}>📋 انسخ</button>
        </div>
      )}

      {data && (
        <>
          <section className="sen-box">
            <h2>{data.client.name} — {data.client.site}</h2>
            <p className="sen-meta">{data.client.planLabel} · {data.client.priceMAD} درهم/شهر · المفتاح {data.client.prefix}… · {data.client.active ? "🟢 نشيط" : "🔴 موقوف"} · منذ {data.client.since.slice(0, 10)}</p>
            <div className="sen-usagebar"><div style={{ width: `${pct}%` }} /></div>
            <p className="sen-meta">استعمال هاد الشهر: <b>{data.usage.monthUsed}</b> / {data.usage.quota} فحص ({pct}%) · المجموع الكلي: {data.usage.total}</p>
            <div className="sen-actions">
              {data.usage.byAction.map((a) => <span key={a.action} className="sen-chip">{ACTION_AR[a.action] ?? a.action}: {a.n}</span>)}
            </div>
            <button type="button" className="sen-rotate" onClick={() => void rotate()}>🔁 دوّر المفتاح (عند التسرب)</button>
          </section>

          <section className="sen-box">
            <h2>📋 آخر الفحوصات على موقعك ({data.usage.recent.length})</h2>
            {data.usage.recent.length === 0 && <p className="sen-empty">حتى فحص باقي — اربط موقعك بالـ API وغادي يبدا التسجيل هنا.</p>}
            {data.usage.recent.map((r, i) => (
              <div key={i} className="sen-row">
                <span>{ACTION_AR[r.action] ?? r.action}</span><code>{r.ip || "—"}</code>
                {r.tool && <b>🧰 {r.tool}</b>}
                <span className="sen-path">{r.path}</span>
                <small>{r.created_at.slice(0, 19).replace("T", " ")}</small>
              </div>
            ))}
          </section>
        </>
      )}
      <p className="sen-note">المفتاح محفوظ في متصفحك فقط (localStorage) باش تفتح اللوحة بسرعة — ما كنخزنوش عندنا بصيغتو الكاملة أبدًا، غير الـ hash ديالو.</p>
    </div>
  );
}
