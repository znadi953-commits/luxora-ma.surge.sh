import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { SITE_DOCTOR_COPY } from "@/site-doctor/copy";
import { AUDIT_GROUPS, CODE_AUDIT, MONITORING_ITEMS, PROTECTION_DELIVERABLES } from "@/site-doctor/catalog";
import { SiteDoctorClient } from "@/site-doctor-ui/site-doctor-client";

import "@/app-shell/shell.css";
import "@/site-doctor-ui/site-doctor.css";

/* /site-doctor — Site Doctor audit & protection, page entière.
 * Reprend fidèlement le PDF : 8 familles d'audit passif + audit code, rapport Darija/FR gradué,
 * protection (headers/.htaccess), monitoring + 2 garde-fous éthiques, 3 packs en $, et démo réelle
 * branchée sur /api/site-doctor (securityAudit réel, pas un mock).
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  if (lang === "en") {
    return {
      title: "Site Doctor — audit & protection for your sites",
      description:
        "Passive audit (headers, SSL, .env, DMARC) scored A→F with proof + fixes. Global freemium: Free Scan $0, Growth $19/mo, Scale $49/mo + $29 one-shot fix. Real audit + live demo.",
      alternates: { canonical: "/site-doctor" },
      robots: { index: true, follow: true },
    };
  }
  if (lang === "ar") {
    return {
      title: "طبيب الموقع — فحص وحماية مواقعكم",
      description:
        "فحص سلبي (headers، SSL، .env، DMARC) بتقييم A→F ودليل + إصلاحات. مجاني للعالم: Scan مجاني، Growth 19$/شهر، Scale 49$/شهر + إصلاح 29$ مرة واحدة. فحص حقيقي وتجربة مباشرة.",
      alternates: { canonical: "/site-doctor" },
      robots: { index: true, follow: true },
    };
  }
  return {
    title: "Site Doctor — audit & protection de vos sites",
    description:
      "Audit passif (headers, SSL, .env, DMARC) noté A→F avec preuve + fixes. Freemium monde : Scan gratuit 0 $, Growth 19 $/mois, Scale 49 $/mois + fix 29 $ one-shot. Audit réel + démo live.",
    alternates: { canonical: "/site-doctor" },
    robots: { index: true, follow: true },
  };
}

export default async function SiteDoctorPage() {
  const lang = await getLang();
  const c = SITE_DOCTOR_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  const packs = [
    { name: "Free Scan", price: "0 $", desc: "Audit A→F + preuves — gratuit monde entier" },
    { name: "Growth", price: "19 $ / mois", desc: "Scan illimité + fixes + monitoring hebdo" },
    { name: "Scale", price: "49 $ / mois", desc: "Monitoring quotidien + alertes instant + fix 29 $ one-shot" },
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Site Doctor — audit & protection",
    description: c.lead,
    provider: { "@type": "Organization", name: "Zin Studio", url: "https://luxora-studio-blush.vercel.app" },
    offers: packs.map((p) => ({
      "@type": "Offer",
      name: p.name,
      priceCurrency: "USD",
      description: p.desc,
      url: "https://luxora-studio-blush.vercel.app/site-doctor#prix",
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="site-doctor" lang={lang} />

      <div className="sd">
        {/* hero */}
        <header className="sd-hero">
          <span className="sd-halo" aria-hidden />
          <div className="sd-hero-inner">
            <p className="sd-eyebrow">
              <span className="sd-dot" aria-hidden />
              {c.eyebrow}
            </p>
            <h1 className="sd-title">
              {c.title} <span>{c.accent}</span>
            </h1>
            <p className="sd-lead">{c.lead}</p>
            <div className="sd-actions">
              <a href="#demo" className="sd-btn sd-btn--blue">
                {c.heroCta} →
              </a>
              <a href="#prompt" className="sd-btn sd-btn--ghost">
                {c.heroGhost}
              </a>
            </div>
            <div className="sd-badges">
              {c.badges.map((b) => (
                <span key={b} className="sd-badge">
                  {b}
                </span>
              ))}
            </div>
            <div className="sd-stats">
              {c.stats.map((s) => (
                <div key={s.label} className="sd-stat">
                  <b>{s.value}</b>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
            <p className="sd-note">{c.note}</p>
          </div>
        </header>

        {/* what */}
        <section className="sd-section">
          <h2 className="sd-h2">{c.whatTitle}</h2>
          <p className="sd-sub">{c.whatLead}</p>
          <div className="sd-groups">
            {AUDIT_GROUPS.map((g) => (
              <div key={g.id} className="sd-group">
                <h4>{g.title}</h4>
                <ul>
                  {g.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginTop:12 }}>
            <div className="sd-group">
              <h4>{c.codeTitle}</h4>
              <ul>{CODE_AUDIT.map((it) => <li key={it}>{it}</li>)}</ul>
            </div>
            <div className="sd-group">
              <h4>Protection — livrables</h4>
              <ul>{PROTECTION_DELIVERABLES.map((it) => <li key={it}>{it}</li>)}</ul>
            </div>
          </div>
          <div style={{ marginTop:12, display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10 }}>
            <div className="sd-group" style={{ background:"var(--sd-panel2)" }}>
              <h4>{c.reportTitle}</h4>
              <p className="sd-muted">{c.reportLead}</p>
              <div className="sd-sev">
                {c.severity.map((s) => (
                  <span key={s.id} className="sd-chip">
                    <i style={{ background: s.color }} />
                    {s.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="sd-group" style={{ gridColumn:"span 2" }}>
              <h4>Exemples (tels que rendus)</h4>
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {c.reportSample.map((ex) => (
                  <div key={ex.title} style={{ padding:"8px 10px", borderRadius:10, background:"var(--sd-panel2)", border:"1px solid var(--sd-line)", borderLeft:"3px solid var(--sd-blue)" }}>
                    <strong style={{ fontSize:12, color: ex.severity==="Critique"||ex.severity==="Critical"||ex.severity==="حرج" ? "#fca5a5" : ex.severity==="Haute"||ex.severity==="High"||ex.severity==="مرتفع"?"#fdba74":"#fde68a" }}>{ex.severity}</strong> · {ex.title}
                    <div className="sd-muted" style={{ marginTop:4 }}>{ex.risk}</div>
                    <code style={{ marginTop:6, display:"block", padding:"6px 8px", borderRadius:6, background:"#0d0f12", border:"1px solid rgba(255,255,255,0.08)", fontSize:11, color:"#cbd5e1" }}>{ex.fix}</code>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="sd-group" style={{ marginTop:12 }}>
            <h4>{c.monitorTitle}</h4>
            <ul>
              {MONITORING_ITEMS.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </div>
        </section>

        <SiteDoctorClient lang={lang} />
      </div>

      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
