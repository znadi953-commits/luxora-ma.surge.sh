"use client";

import { useState } from "react";

/* نموذج lead ديال الصفحة الرئيسية (2026-11-23) : كيصيفط لـ /api/intake/lead،
 * والمالك كيوصلو تنبيه Telegram مع التصنيف والأزرار. حتى رسالة ما كتصيفط
 * للزبون تلقائيًا — المسودة كينسخها المالك بنفسو. */
const SERVICES = ["موقع ويب", "متجر إلكتروني", "فيديو / محتوى", "حماية SENTINEL", "أتمتة", "حاجة أخرى"];

export function LeadForm() {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/intake/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          contact: form.get("contact"),
          service: form.get("service"),
          message: form.get("message"),
          company_site: form.get("company_site"),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) setState("done");
      else { setError(data.error || "وقع مشكل — عاود المحاولة"); setState("error"); }
    } catch {
      setError("ما كاينش اتصال — عاود المحاولة");
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div className="lx-lead-done" role="status">
        <b>✅ وصلاتنا رسالتك!</b>
        <p>غادي نرجعو ليك في أقرب وقت. إلا كنتي مستعجل، تقدر تكمل دابا في الشات من بعد التسجيل.</p>
      </div>
    );
  }

  return (
    <form className="lx-lead-form" onSubmit={submit}>
      <label>الاسم
        <input name="name" required minLength={2} maxLength={80} placeholder="اسمك أو اسم النشاط" autoComplete="name" />
      </label>
      <label>الهاتف أو الإيميل
        <input name="contact" required maxLength={120} placeholder="06 XX XX XX XX أو email@example.com" autoComplete="tel" dir="ltr" />
      </label>
      <label>شنو خاصك؟
        <select name="service" defaultValue={SERVICES[0]}>
          {SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <label className="lx-lead-wide">قول لينا على مشروعك
        <textarea name="message" required minLength={5} maxLength={1200} rows={4} placeholder="مثال: عندي محل وبغيت موقع بالمنتجات والثمن، وبغيتو يكون واجد هاد الشهر…" />
      </label>
      <input type="text" name="company_site" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", opacity: 0 }} />
      {state === "error" ? <p className="lx-lead-error" role="alert">⚠️ {error}</p> : null}
      <button type="submit" className="lx-btn-lime lx-lead-submit" disabled={state === "sending"}>
        {state === "sending" ? "كنصيفطو…" : "📩 صيفط الطلب"}
      </button>
      <p className="lx-lead-note">بلا حساب وبلا التزام — الطلب كيوصل مباشرة لفريق الاستوديو، والرد بشري.</p>
    </form>
  );
}
