import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { NEXUS_COPY } from "@/nexus/copy";
import { NEXUS_STATS } from "@/nexus/catalog";
import { NexusClient } from "@/nexus-ui/nexus-client";

import "@/app-shell/shell.css";
import "@/nexus-ui/nexus.css";

/* /nexus — ZIN NEXUS, une page = tout le site.
 *
 * 88 pages / 66 outils / 7 agents / 1 chat — en un seul hub futuriste,
 * animé, fouillable, branché sur le vrai routeur. Chaque carte renvoie à
 * la vraie page qui tourne avec sa preuve — rien n'est une image.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  if (lang === "en") {
    return {
      title: "ZIN Nexus — one page, whole studio",
      description: `${NEXUS_STATS.routes} pages, ${NEXUS_STATS.agentTools} tools, 7 agents, 1 chat — in one futuristic, animated, searchable hub. Everything counted from the repo, everything clickable to the real page.`,
      alternates: { canonical: "/nexus" },
      robots: { index: true, follow: true },
    };
  }
  if (lang === "ar") {
    return {
      title: "ZIN Nexus — صفحة واحدة، الاستوديو كاملًا",
      description: `${NEXUS_STATS.routes} صفحة، ${NEXUS_STATS.agentTools} أداة، 7 وكلاء، دردشة واحدة — في hub واحد مستقبلي متحرك قابل للبحث. كل شيء محسوب من المستودع وكل بطاقة تفتح الصفحة الحقيقية.`,
      alternates: { canonical: "/nexus" },
      robots: { index: true, follow: true },
    };
  }
  return {
    title: "ZIN Nexus — une page, tout le studio",
    description: `${NEXUS_STATS.routes} pages, ${NEXUS_STATS.agentTools} outils, 7 agents, 1 chat — en un seul hub futuriste animé et fouillable. Tout compté depuis le repo, chaque carte ouvre la vraie page avec sa preuve.`,
    alternates: { canonical: "/nexus" },
    robots: { index: true, follow: true },
  };
}

export default async function NexusPage() {
  const lang = await getLang();
  const c = NEXUS_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "ZIN Nexus",
    description: c.lead,
    isPartOf: { "@type": "WebSite", name: "Zin Studio", url: "https://luxora-studio-blush.vercel.app" },
    numberOfItems: NEXUS_STATS.routes,
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="nexus" lang={lang} />

      <div className="nx">
        <div className="nx-bg" aria-hidden />
        <div className="nx-grid" aria-hidden />
        <div className="nx-scan" aria-hidden />
        <span className="nx-orb nx-orb--1" aria-hidden />
        <span className="nx-orb nx-orb--2" aria-hidden />
        <span className="nx-orb nx-orb--3" aria-hidden />

        {/* hero */}
        <header className="nx-hero">
          <p style={{ margin: 0, fontFamily: "ui-monospace, monospace", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--nx-cyan)", fontWeight: 700 }}>{c.eyebrow}</p>
          <h1>
            <span>{c.title}</span>
            <span>{c.titleAccent}</span>
          </h1>
          <p className="nx-kicker">{c.kicker}</p>
          <p className="nx-lead">{c.lead}</p>
          <div className="nx-cta">
            <a href="#quick" className="nx-btn nx-btn--primary">Entrer dans Nexus →</a>
            <a href="#chat" className="nx-btn nx-btn--ghost">Parler au hub</a>
          </div>
          <div className="nx-badges">
            {c.badges.map((b) => (
              <span key={b} className="nx-badge">{b}</span>
            ))}
          </div>
          <div className="nx-stats" aria-label={c.statsLabel}>
            <div className="nx-stat"><b>{NEXUS_STATS.routes}</b><span>pages</span></div>
            <div className="nx-stat"><b>{NEXUS_STATS.agentTools}</b><span>outils</span></div>
            <div className="nx-stat"><b>7</b><span>agents</span></div>
            <div className="nx-stat"><b>{NEXUS_STATS.systemChecks}</b><span>checks</span></div>
            <div className="nx-stat"><b>{NEXUS_STATS.conversionRoutes}</b><span>conversions</span></div>
            <div className="nx-stat"><b>3</b><span>langues · RTL</span></div>
          </div>
          <p className="nx-hint">{c.statsLabel} · {c.hintBar}</p>
        </header>

        <NexusClient lang={lang} />
      </div>

      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
