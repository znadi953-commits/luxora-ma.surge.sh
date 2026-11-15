import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ECHELLE_COPY } from "@/echelle/copy";
import { RUNGS } from "@/echelle/ladder";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/echelle/echelle.css";

/* /echelle — l'échelle de l'IA, avec les preuves et les refus.
 *
 * Page rendue côté serveur, sans JavaScript : la liste des sept barreaux, leurs preuves et leurs
 * manques doivent être lisibles par un crawler et par un client qui ouvre la page sans script. Ce
 * qui est écrit ici engage le studio : un barreau ne monte que si son fichier existe, et les deux
 * derniers barreaux sont nommés pour ce qu'ils sont — hors de portée, et une spéculation.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].ladder;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/echelle" },
  };
}

export const dynamic = "force-dynamic";

export default async function LadderPage() {
  const lang = await getLang();
  const copy = ECHELLE_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.title,
    numberOfItems: RUNGS.length,
    itemListElement: RUNGS.map((rung, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: copy.rungs[rung.id].name,
      description: copy.rungs[rung.id].truth,
      additionalType: copy.ui.states[rung.state].label,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="echelle" lang={lang} />

      <main className="zec-page">
        <header className="zec-head">
          <p className="zec-eyebrow">{copy.ui.eyebrow}</p>
          <h1>{copy.ui.title}</h1>
          <p className="zec-lead">{copy.ui.lead}</p>
        </header>

        {/* Ce titre était `hidden` : un h2 dans le HTML mais invisible à l'écran. Un moteur le
            compte, un lecteur d'écran ne le lit pas — et une page qui cache ses propres titres est
            exactement ce qu'un audit reproche. Il est visible, et il annonce les sept barreaux. */}
        <h2 className="zec-ladder-title">{copy.ui.ladderTitle}</h2>
        <ol className="zec-ladder">
          {RUNGS.map((rung) => {
            const words = copy.rungs[rung.id];
            const state = copy.ui.states[rung.state];
            return (
              <li key={rung.id} className="zec-rung" data-state={rung.state}>
                <div className="zec-rung-head">
                  <h3 className="zec-rung-name">{words.name}</h3>
                  <span className={`zec-state ${rung.state}`}>{state.label}</span>
                  <span className="zec-state-note">{state.note}</span>
                </div>

                <div className="zec-facts">
                  <div>
                    <span className="zec-fact-label">{copy.ui.asksLabel}</span>
                    <p className="zec-fact-text">{words.asks}</p>
                  </div>
                  <div>
                    <span className="zec-fact-label">{copy.ui.truthLabel}</span>
                    <p className="zec-fact-text">{words.truth}</p>
                  </div>
                  <div>
                    <span className="zec-fact-label">{copy.ui.missingLabel}</span>
                    <p className="zec-fact-text">{words.missing}</p>
                  </div>
                </div>

                <ul className="zec-numbers" aria-label={copy.ui.numbersLabel}>
                  {rung.numbers.map((number) => (
                    <li key={number.label} className="zec-number">
                      <b>{number.value}</b>
                      <span>{number.label}</span>
                    </li>
                  ))}
                </ul>

                <ul className="zec-proof" aria-label={copy.ui.evidenceLabel}>
                  {rung.evidence.map((entry) => (
                    <li key={entry.label}>
                      {entry.href ? <a href={entry.href}>{entry.label}</a> : <code>{entry.label}</code>}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>

        <section className="zec-verdict">
          <h2>{copy.ui.verdictTitle}</h2>
          <p>{copy.ui.verdictLead}</p>
          <div className="zec-twocol">
            <div className="zec-col yes">
              <h3>{copy.ui.sellTitle}</h3>
              <ul>
                {copy.ui.sell.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="zec-col no">
              <h3>{copy.ui.neverTitle}</h3>
              <ul>
                {copy.ui.never.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="zec-cta">
            {copy.ui.cta.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </div>
          <p className="zec-foot">{copy.ui.footnote}</p>
        </section>

        {/* ── comment vérifier, plutôt que croire ─────────────────────────────────────────────── */}
        <section className="zec-verify">
          <h2>{copy.ui.verifyTitle}</h2>
          <p className="zec-verify-lead">{copy.ui.verifyLead}</p>
          <nav className="zec-verify-links" aria-label={copy.ui.verifyTitle}>
            {copy.ui.verify.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </section>
      </main>

      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
