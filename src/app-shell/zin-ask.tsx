"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type ZinTurn = { role: "user" | "assistant"; content: string };

/* « Zin — المساعد » — لوحة المساعد (style vendredi ⇄ Ai SideBar) مفتوحة فوق الشات.
   كل جواب كيرجع من /api/assistant الحقيقي (grounded على معرفة الموقع، 30/h/IP) —
   بلا ذاكرة مخترعة وبلا أدوات خارج السيت. Escape تسدّ اللوحة. */

export function ZinAsk({ onClose }: { onClose: () => void }) {
  const [turns, setTurns] = useState<ZinTurn[]>([
    { role: "assistant", content: "أنا Zin. سولني أي حاجة تخص الاستوديو — الأثمنة، الخدمات، شنو تقدر تدير وشنو منعرفش." },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns, busy]);

  const ask = useCallback(async () => {
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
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
      const reply = (data.text ?? "").trim() || data.error || "ماكاينش جواب دابا — جرب فالشات الكامل.";
      setTurns((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setTurns((prev) => [...prev, { role: "assistant", content: "تعذر الاتصال بالمساعد — جرب فالشات الكامل." }]);
    } finally {
      setBusy(false);
    }
  }, [draft, busy, turns]);

  return (
    <section className="zsf open" role="dialog" aria-modal="false" aria-label="Zin — المساعد">
      <div className="zsf-head">
        <span className="zsf-orb" aria-hidden />
        <div className="zsf-title">
          <strong>Zin — المساعد</strong>
          <small>{busy ? "يكتب…" : "جاهز"} · معرفة الموقع</small>
        </div>
        <button type="button" className="zsf-close" onClick={onClose} aria-label="سدّ اللوحة">✕</button>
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
      <p className="zsf-note">جواب موجّه بمعرفة الموقع — <Link href="/echelle">شوف فين كيسالي السيت ←</Link></p>
    </section>
  );
}
