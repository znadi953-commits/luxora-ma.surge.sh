"use client";

import { useEffect, useState } from "react";

import "./onboarding.css";

const KEY = "luxora_onboarded_v1";
const FIRST_SEEN = "luxora_first_seen_v1";

const QUICK = [
  "بغيت نعرف ثمن التوصيل لمدينة أكادير وشنو هي آجال التسليم",
  "عاونّي نكتب وصف منتج بالدارجة لصفحة البيع ديالي",
  "حسب ليا هامش الربح: كنشرِي بـ 80 درهم وكنبيع بـ 129 درهم",
  "شنو خاصني قانونياً باش نبيع أونلاين فالمغرب؟",
];

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/* Onboarding première visite, en darija (script arabe + latin) : ce que Zin
   sait faire pour un commerce marocain, 4 départs en un tap, installation PWA.
   Mesure M4 (locale, honnête) : première visite + retour J+7 dans localStorage,
   aucun tracking tiers. */
export function DarijaOnboarding() {
  const [visible, setVisible] = useState(false);
  const [installEvt, setInstallEvt] = useState<InstallPrompt | null>(null);
  const [isReturn7, setIsReturn7] = useState(false);

  useEffect(() => {
    try {
      const now = Date.now();
      const first = Number(localStorage.getItem(FIRST_SEEN) ?? "0");
      if (!first) localStorage.setItem(FIRST_SEEN, String(now));
      else if (now - first >= 7 * 24 * 3600 * 1000) setIsReturn7(true);
      if (!localStorage.getItem(KEY)) setVisible(true);
    } catch { /* stockage bloqué : on n'affiche rien plutôt que de casser le chat */ }
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPrompt); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!visible) return null;

  const close = () => {
    try { localStorage.setItem(KEY, new Date().toISOString()); } catch { /* ignore */ }
    setVisible(false);
  };
  const pick = (q: string) => {
    window.dispatchEvent(new CustomEvent("luxora:quick-prompt", { detail: q }));
    close();
  };
  const install = async () => {
    if (!installEvt) return;
    await installEvt.prompt().catch(() => {});
    setInstallEvt(null);
    close();
  };

  return (
    <section className="lux-onb" role="dialog" aria-label="مرحباً بك في Luxora">
      <button type="button" className="lux-onb-x" onClick={close} aria-label="إغلاق">✕</button>
      <h2 className="lux-onb-title">مرحباً بيك فـ Luxora 👋 <span className="lux-onb-lat">— Zin كيعاونك بالدارجة</span></h2>
      <p className="lux-onb-sub">
        اسأل على التجارة، الأثمنة بالدرهم، التوصيل، الفواتير، ولا أي خدمة للورشة ديالك.
        أول 3 أسئلة مجاناً بلا حساب.
      </p>
      <div className="lux-onb-chips">
        {QUICK.map((q) => (
          <button key={q} type="button" className="lux-onb-chip" onClick={() => pick(q)}>{q}</button>
        ))}
      </div>
      <div className="lux-onb-actions">
        {installEvt ? (
          <button type="button" className="lux-onb-install" onClick={() => void install()}>📲 ثبّت التطبيق فالهاتف</button>
        ) : (
          <span className="lux-onb-hint">📲 للتثبيت: قائمة المتصفح ← « Ajouter à l'écran d'accueil »</span>
        )}
        <a className="lux-onb-share" href="https://t.me/share/url?url=https%3A%2F%2Fluxora-studio-blush.vercel.app%2Fchat&text=Luxora%20Studio%20—%20Zin%20%D9%83%D9%8A%D8%B9%D8%A7%D9%88%D9%86%D9%83%20%D8%A8%D8%A7%D9%84%D8%AF%D8%A7%D8%B1%D8%AC%D8%A9" target="_blank" rel="noreferrer">✈️ شارك فـ Telegram</a>
        <button type="button" className="lux-onb-start" onClick={close}>نبدا ←</button>
      </div>
      {isReturn7 && <p className="lux-onb-ret">رجعتي بعد 7 أيام — مرحباً بيك مرة أخرى 🙏</p>}
    </section>
  );
}
