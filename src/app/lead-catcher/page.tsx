import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { LEAD_CATCHER_COPY } from "@/lead-catcher/copy";
import { PACKS } from "@/lead-catcher/catalog";
import { LeadCatcherClient } from "@/lead-catcher-ui/lead-catcher-client";

import "@/app-shell/shell.css";
import "@/lead-catcher-ui/lead-catcher.css";

/* /lead-catcher — Lead Catcher + Auto Booking, page entière.
 *
 * Le PDF fournit : prompt complet, workflow n8n 13 nœuds, messages de prospection,
 * offre 3 packs en dollars, et intégration widget. Cette page regroupe tout
 * en un endroit, avec carte, prix, prompt copiable et démo live branchée sur
 * /api/lead-catcher (routeChatComplete réel, pas un mock).
 *
 * Contraintes tenues : prix = ceux du PDF (setup 500/1200/2000, abo 150/300/500),
 * JSON {reply, lead, action, booking}, ESCALADE si prix inventé ou humain demandé,
 * 3 langues exhaustives, tokens shell.css uniquement, aucun numéro privé.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  if (lang === "en") {
    return {
      title: "Lead Catcher + Auto Booking — answers in 60s, scores, books",
      description:
        "Agent answers every WhatsApp/Instagram/site message in <60s, scores hot/warm/cold and books into Google/Cal.com. Global SaaS 3 packs $19/$49/$99/mo self-serve (setup $0), done-for-you optional, full n8n prompt + live demo.",
      alternates: { canonical: "/lead-catcher" },
      robots: { index: true, follow: true },
    };
  }
  if (lang === "ar") {
    return {
      title: "صائد العملاء + الحجز التلقائي — رد في 60 ثانية",
      description:
        "وكيل يجيب كل رسالة واتساب/إنستغرام/موقع في أقل من 60 ثانية، يقيّم ساخن/فاتر/بارد ويحجز في Google/Cal.com. ثلاث باقات عالمية 19/49/99$ شهريًا self-serve (إعداد 0$)، إعداد مدفوع اختياري، الموجه الكامل وسير n8n وتجربة حية.",
      alternates: { canonical: "/lead-catcher" },
      robots: { index: true, follow: true },
    };
  }
  return {
    title: "Lead Catcher + Auto Booking — réponse en 60s, scoring, RDV auto",
    description:
      "Un agent qui répond à chaque message WhatsApp/Instagram/site en <60s, score chaud/tiède/froid et réserve dans Google/Cal.com. 3 packs SaaS monde 19/49/99 $/mois self-serve (setup 0 $), done-for-you en option, prompt n8n complet et démo live.",
    alternates: { canonical: "/lead-catcher" },
    robots: { index: true, follow: true },
  };
}

export default async function LeadCatcherPage() {
  const lang = await getLang();
  const c = LEAD_CATCHER_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Lead Catcher + Auto Booking",
    description: c.lead,
    provider: { "@type": "Organization", name: "Zin Studio", url: "https://luxora-studio-blush.vercel.app" },
    offers: PACKS.map((p) => ({
      "@type": "Offer",
      name: p.name,
      price: p.monthly,
      priceCurrency: "USD",
      description: `${p.channels} · ${p.languages}`,
      url: `https://luxora-studio-blush.vercel.app/lead-catcher#prix`,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="lead-catcher" lang={lang} />

      <div className="lc">
        {/* hero */}
        <header className="lc-hero">
          <span className="lc-halo" aria-hidden />
          <div className="lc-hero-inner">
            <p className="lc-eyebrow">
              <span className="lc-dot" aria-hidden />
              {c.eyebrow}
            </p>
            <h1 className="lc-title">
              {c.title} <span>{c.titleAccent}</span>
            </h1>
            <p className="lc-lead">{c.lead}</p>
            <div className="lc-actions">
              <a href="#demo" className="lc-btn lc-btn--lime">
                {c.heroCta} →
              </a>
              <a href="#prompt" className="lc-btn lc-btn--ghost">
                {c.heroGhost}
              </a>
            </div>
            <div className="lc-badges" aria-label="Features">
              {c.badges.map((b) => (
                <span key={b} className="lc-badge">
                  {b}
                </span>
              ))}
            </div>
            <div className="lc-stats" aria-label="Stats">
              {c.stats.map((s) => (
                <div key={s.label} className="lc-stat">
                  <b>{s.value}</b>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
            <p className="lc-note">{c.quickNote}</p>
          </div>
        </header>

        {/* who — 3 cartes */}
        <section className="lc-section">
          <h2 className="lc-h2">{c.whoTitle}</h2>
          <p className="lc-sub">{c.whoLead}</p>
          <div className="lc-cards">
            {c.who.map((card) => (
              <div key={card.title} className="lc-card">
                <h3>{card.title}</h3>
                <p>{card.text}</p>
                <p className="lc-cannot">
                  <b>✕ {lang === "ar" ? "لا يفعل" : lang === "en" ? "Won't" : "Ne fait pas"} : </b>
                  {card.cannot}
                </p>
              </div>
            ))}
          </div>
        </section>

        <hr className="lc-divider" />

        {/* how */}
        <section className="lc-section lc-section--alt">
          <h2 className="lc-h2">{c.howTitle}</h2>
          <p className="lc-sub">{c.howLead}</p>
          <div className="lc-steps">
            {c.howSteps.map((step) => (
              <div key={step.n} className="lc-step">
                <b>{step.n}</b>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* packs + prompt + workflow + messages + install + demo + faq — client */}
        <LeadCatcherClient lang={lang} />
      </div>

      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
