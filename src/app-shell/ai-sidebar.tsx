"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useSession } from "./session-store";
import "./ai-sidebar.css";

type ZinTurn = { role: "user" | "assistant"; content: string };
type AuditEntry = { tool: string; ask: string | null; ok: boolean | null; refused: boolean; ms: number };

/* « Zin AI SideBar » — مثل Ai SideBar ديال code.xr، مبني على صفحاتنا الحقيقية.
   Collapsed = rail أيقونات (قابلة للطيّ بحركة ناعمة)، والتمدد = بانيل كامل مع
   « Ask Zin » الحقيقي (نفس مِرور /api/assistant: grounded على معرفة الموقع).
   كل رابط تحت هو صفحة موجودة فعلاً فالسيت — ماشي ديكور. */

const MAIN = [
  { href: "/", icon: "⌂", label: "الرئيسية", tip: "home dashboard" },
  { href: "/chat", icon: "✦", label: "الشات", tip: "الشات الكامل" },
  { href: "/atelier", icon: "🧪", label: "الورشة", tip: "Atelier — مهام طويلة" },
  { href: "/admin", icon: "📊", label: "لوحة القيادة", tip: "admin — المالك فقط" },
];
const BUSINESS = [
  { href: "/tarifs", icon: "💼", label: "التارifs", tip: "العروض والأثمنة" },
  { href: "/agents-gallery", icon: "🏢", label: "وكلاء الشركات", tip: "portails agents d'entreprise" },
  { href: "/lead-catcher", icon: "🧲", label: "Lead Catcher", tip: "اصطياد العملاء" },
  { href: "/ad-studio", icon: "📣", label: "Ad Studio", tip: "الاستوديو الإعلاني" },
];
const TEAM = [
  { href: "/agents", icon: "👥", label: "الفريق", tip: "25 وكيل متخصص" },
  { href: "/agents-live", icon: "🔴", label: "Zin Live", tip: "الزين Live — صوت" },
  { href: "/agents-n8n", icon: "🔄", label: "n8n مكتبة", tip: "أتمتة n8n" },
];
const WORKSPACE = [
  { href: "/code", icon: "⌘", label: "Code", tip: "مساعدة كود" },
  { href: "/brain", icon: "🧠", label: "Brain", tip: "عقل السيت" },
  { href: "/echelle", icon: "🪜", label: "حدودي", tip: "فين كيسالي السيت" },
  { href: "/casablanca", icon: "🌆", label: "BNI CASA", tip: "مدينة كازا" },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "Z") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function AiSidebar() {
  const { me } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [flyout, setFlyout] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [turns, setTurns] = useState<ZinTurn[]>([
    { role: "assistant", content: "أنا Zin. سولني أي حاجة تخص الاستوديو — الأثمنة، الخدمات، شنو نعرف ندير وشنو منعرفش." },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  /* الحالة المحفوظة (rail ولا open) + اختصار ⌘J */
  useEffect(() => {
    try { setOpen(window.localStorage.getItem("zin-sidebar") === "1"); } catch { /* خاصصيرا */ }
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem("zin-sidebar", open ? "1" : "0"); } catch { /* خاصصيرا */ }
  }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "j" || e.key === "J")) {
        e.preventDefault();
        setFlyout((v) => !v);
      } else if (e.key === "Escape") {
        setFlyout(false);
        setBellOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (flyout) inputRef.current?.focus();
  }, [flyout]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns, busy]);

  const ask = useCallback(async () => {
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    setFlyout(true);
    const next: ZinTurn[] = [...turns, { role: "user", content: question }];
    setTurns(next);
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-8) }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      const reply = (data.text ?? "").trim() || data.error || "ماكاينش جواب دابا — جرّب فالشات الكامل.";
      setTurns((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setTurns((prev) => [...prev, { role: "assistant", content: "تعذر الاتصال — جرّب فالشات الكامل." }]);
    } finally {
      setBusy(false);
    }
  }, [draft, busy, turns]);

  const toggleBell = useCallback(async () => {
    const opening = !bellOpen;
    setBellOpen(opening);
    if (opening && me?.role === "admin" && audit === null) {
      try {
        const res = await fetch("/api/admin/audit?limit=5");
        const data = (await res.json().catch(() => ({}))) as { entries?: AuditEntry[] };
        setAudit(Array.isArray(data.entries) ? data.entries : []);
      } catch {
        setAudit([]);
      }
    }
  }, [bellOpen, me?.role, audit]);

  const activeTip = (tip: string) => tip;

  return (
    <>
      {/* ── الـ rail الجانبية ── */}
      <aside className={`zsb${open ? " open" : ""}`} aria-label=" Zin AI SideBar">
        <button type="button" className="zsb-toggle" onClick={() => setOpen((v) => !v)} aria-label={open ? "طيّ الشريط" : "فتح الشريط"}>
          {open ? "»" : "«"}
        </button>

        <Link href="/" className="zsb-brand" aria-label="Luxora Studio — الرئيسية">
          <span className="zsb-logo">Z</span>
          <span className="zsb-brand-txt">
            <strong>ZIN · Luxora</strong>
            <small>AI Workspace</small>
          </span>
        </Link>

        {/* Ask Zin — حقيقي: /api/assistant (grounded) — ⌘J */}
        <button type="button" className="zsb-ask" data-tip={activeTip("سول Zin… ⌘J")} onClick={() => setFlyout((v) => !v)} aria-label="سول Zin">
          <span className="zsb-ask-orb" aria-hidden />
          <span className="zsb-ask-label">سول Zin… أي حاجة</span>
          <kbd className="zsb-kbd">⌘J</kbd>
        </button>

        <div className="zsb-scroll">
          {[
            { label: "Main", items: MAIN },
            { label: "Business", items: BUSINESS },
            { label: "Team", items: TEAM },
            { label: "Workspace", items: WORKSPACE },
          ].map((section) => (
            <div key={section.label}>
              <div className="zsb-sect">{section.label}</div>
              {section.items.map((item) => {
                const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                return (
                  <Link key={item.href} href={item.href} className={`zsb-item${active ? " active" : ""}`} data-tip={item.tip} aria-current={active ? "page" : undefined}>
                    <span className="zsb-ico" aria-hidden>{item.icon}</span>
                    <span className="zsb-item-txt">
                      <strong>{item.label}</strong>
                      <small>{item.tip}</small>
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* ── الساق: الحساب + التحديثات (المالك) ── */}
        <div className="zsb-foot">
          <Link href={me ? "/account" : "/login"} className="zsb-avatar" title={me ? me.email ?? me.name : "دخّل / سجّل"}>
            {me ? initials(me.name || me.email || "Z") : "?"}
          </Link>
          <span className="zsb-foot-txt">
            <strong>{me ? me.name || "حسابي" : "ضيف — سجّل باش تفتح كلشi"}</strong>
            <small>{me?.role === "admin" ? "الدور: المالك ✓" : me ? "حساب فعّال" : "زوار: 3 أسئلة تجربة"}</small>
          </span>
          {me?.role === "admin" ? (
            <>
              <button type="button" className="zsb-bell" onClick={toggleBell} aria-label="آخر نشاطات الأدوات" title="آخر نشاطات الأدوات (admin)">🔔</button>
              {bellOpen ? (
                <div className="zsb-drop" role="dialog" aria-label="آخر النشاطات">
                  <h4>آخر الأدوات (admin)</h4>
                  {audit === null ? <div className="zsb-drop-row">⏳ كنقلب…</div> : audit.length === 0 ? <div className="zsb-drop-row">ماكاينش نشاط بعد.</div> : audit.map((row, i) => (
                    <div className="zsb-drop-row" key={i}>
                      <span>{row.refused ? "⛔" : row.ok === false ? "⚠" : "✓"} <code>{row.tool}</code></span>
                      <span>{row.ms}ms</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </aside>

      {/* ── لوحة Zin المصغّرة (أسلوب Friday) ── */}
      <section className={`zsf${flyout ? " open" : ""}`} role="dialog" aria-label="Zin — المساعد" aria-hidden={!flyout}>
        <div className="zsf-head">
          <span className="zsb-ask-orb" aria-hidden />
          <div className="zsf-title">
            <strong>Zin — المساعد</strong>
            <small>{busy ? "يكتب…" : "جاهز"} · معرفة الموقع</small>
          </div>
          <button type="button" className="zsf-close" onClick={() => setFlyout(false)} aria-label="سدّ اللوحة">×</button>
        </div>
        <div className="zsf-log" ref={logRef}>
          {turns.map((turn, i) => (
            <div key={i} className={`zsf-msg ${turn.role === "user" ? "user" : "bot"}`} dir="auto">{turn.content}</div>
          ))}
          {busy ? <div className="zsf-typing" aria-label="Zin يكتب"><span /><span /><span /></div> : null}
        </div>
        <form className="zsf-foot" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
          <input ref={inputRef} className="zsf-input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="سول Zin أي حاجة…" aria-label="سول Zin" maxLength={800} />
          <button type="submit" className="zsf-send" disabled={busy || !draft.trim()} aria-label="أرسل">↑</button>
        </form>
        <p className="zsf-note">جواب موجّه بمعرفة الموقع — <Link href="/chat">كمل فالشات الكامل ←</Link></p>
      </section>

      {/* زر عائم للهاتف */}
      <button type="button" className="zsb-fab" onClick={() => setFlyout((v) => !v)} aria-label="سول Zin">⚡</button>
    </>
  );
}
