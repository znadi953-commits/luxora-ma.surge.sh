"use client";

import { useState } from "react";
import Link from "next/link";

import "./sentinel.css";

const PLANS = [
  { id: "site", label: "SITE — 99 درهم/شهر", quota: "10,000 فحص/شهر" },
  { id: "business", label: "BUSINESS — 249 درهم/شهر", quota: "100,000 فحص/شهر" },
  { id: "company", label: "COMPANY — 999 درهم/شهر", quota: "1,000,000 فحص/شهر · حتى 5 مواقع" },
];

export function SentinelRegisterClient() {
  const [form, setForm] = useState({ name: "", email: "", site: "", plan: "site" });
  const [apiKey, setApiKey] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/sentinel/clients", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    const data = (await r?.json().catch(() => null)) as { apiKey?: string; error?: string } | null;
    setBusy(false);
    if (r?.ok && data?.apiKey) {
      setApiKey(data.apiKey);
      try { localStorage.setItem("sentinel.apiKey", data.apiKey); } catch { /* ignore */ }
    } else setErr(data?.error ?? "وقع مشكل — عاود المحاولة.");
  };

  if (apiKey) {
    return (
      <div className="sen">
        <h1>🎉 تسجلتي في SENTINEL</h1>
        <p className="sen-lead">هادا هو <b>مفتاح API</b> ديالك — كيبان <b>مرة وحدة</b>. خزنو في بلاصة آمنة (مدير كلمات سر)، وإذا تسرب دوّرو من اللوحة والمفتاح القديم غادي يموت فورًا.</p>
        <div className="sen-keybox">
          <code>{apiKey}</code>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(apiKey); setCopied(true); }}>
            {copied ? "✅ تنسخ" : "📋 انسخ"}
          </button>
        </div>
        <h2>🔌 اربط موقعك في دقيقة :</h2>
        <pre className="sen-code">{`const r = await fetch("https://luxora-studio-blush.vercel.app/api/sentinel/check", {
  method: "POST",
  headers: { "content-type": "application/json", "x-api-key": "${apiKey.slice(0, 17)}…" },
  body: JSON.stringify({ method, path, query, userAgent, ip }),
});
const { action } = await r.json(); // allow | tarpit | block | decoy`}</pre>
        <p><Link className="sen-cta" href="/sentinel-dashboard">📊 ادخل للوحة الاستعمال ديالك ←</Link></p>
        <p className="sen-note">التسجيل كيبدا التجربة داخل الحصة الشهرية. التفعيل التجاري والدفع (proforma) عند التواصل مع فريق Luxora — بلا دفع، الحصة ما كتتجددش تجاريًا بعد أول شهر.</p>
      </div>
    );
  }

  return (
    <div className="sen">
      <h1>🛡️ سجّل في SENTINEL</h1>
      <p className="sen-lead">الوكيل الدفاعي لأي موقع أو شركة: كشف أدوات الاختراق ببصماتها، حظر وإبطاء وخداع، وتنبيهات بالأدلة. سجّل وخود مفتاحك في الحين.</p>
      <form className="sen-form" onSubmit={submit}>
        <label>الاسم / الشركة<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: متجر الأطلس" /></label>
        <label>الإيميل<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></label>
        <label>موقعك<input required value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} placeholder="example.com" /></label>
        <label>الخطة
          <select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
            {PLANS.map((p) => <option key={p.id} value={p.id}>{p.label} · {p.quota}</option>)}
          </select>
        </label>
        <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ display: "none" }} aria-hidden />
        {err && <p className="sen-err">{err}</p>}
        <button type="submit" disabled={busy}>{busy ? "كنسجل…" : "🔑 أنشئ مفتاح API ديالي"}</button>
      </form>
      <p className="sen-note">عندك مفتاح من قبل؟ <Link href="/sentinel-dashboard">ادخل للوحة الاستعمال</Link> · <Link href="/sentinel-service">تفاصيل الخدمة والأثمنة</Link></p>
    </div>
  );
}
