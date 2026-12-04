"use client";

import Link from "next/link";

/* The LIVE button inside /chat: one click straight into the Zin Live room
   (/agents-live — the agents de conduite d'activité technique, talking out loud).
   Sits next to the ☰ site menu, borrows its skin. */
export function LiveButton() {
  return (
    <Link
      href="/agents-live"
      className="zla-btn"
      aria-label="Zin Live — الوكلاء ديال النشاط التقني، كلّمهم نيشان"
      title="Zin Live — غرفة الوكلاء الحيّة"
    >
      <span className="zla-dot" aria-hidden />
      Zin Live
    </Link>
  );
}
