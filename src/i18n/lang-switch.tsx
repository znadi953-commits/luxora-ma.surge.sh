"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { LANGS, useLang, dirOf, type Lang } from "./lang";

import "./lang.css";

/* FR · EN · AR, in the bar.
 *
 * Three languages, not four: Darija is gone from the interface — it was half the labels and none of
 * the help. The choice is a cookie, so the next page you open is already in your language, and
 * Arabic switches the direction of the surfaces that were actually translated. */

export function LangSwitch({ compact = false, lang: fromServer }: { compact?: boolean; lang?: Lang }) {
  const [stored, setStored] = useLang();
  const router = useRouter();
  /* a page rendered on the server hands its own language down: then the switch shows what the HTML
     actually says, and a click re-renders the server copy instead of only repainting the ribbon */
  const lang = fromServer ?? stored;
  const setLang = (next: Lang) => {
    setStored(next);
    if (fromServer) setTimeout(() => router.refresh(), 0);
  };

  /* a reader who chose Arabic gets the right-to-left direction on the translated surfaces only */
  useEffect(() => {
    document.documentElement.lang = lang === "ar" ? "ar" : lang;
    document.body.dataset.dir = dirOf(lang);
  }, [lang]);

  return (
    <div className={`lang-switch${compact ? " lang-switch--compact" : ""}`} role="group" aria-label="Langue / Language / اللغة">
      {LANGS.map((entry) => (
        <button
          key={entry.id}
          type="button"
          lang={entry.html}
          aria-pressed={lang === entry.id}
          title={entry.label}
          onClick={() => setLang(entry.id)}
        >
          {entry.id.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
