import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { getLang } from "@/i18n/server";
import { dirOf } from "@/i18n/server";
import { AGENT } from "@/marketing/agent-copy";
import { AgentBoard } from "@/marketing/agent-board";
/* les quatre nombres, comptés ici et non écrits à la main : le registre d'outils, les capacités de
 * cette page, les rôles de /equipe, et les portiers du dépôt (leur compte est écrit par gates.py). */
import { TOOLS } from "@/agent/tools";
import gates from "@/atlas/gates.json";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/marketing/agent-board.css";

/* /agent — ZIN AI AGENT, la page qui rassemble le studio en un seul agent.
 *
 * Rendue côté serveur, sans JavaScript : le titre, les six capacités, leurs limites et les liens
 * doivent être dans le HTML. Un visiteur, un crawler et un aperçu social reçoivent la même page.
 */

export const metadata: Metadata = {
  title: "ZIN AI AGENT — the AI that does more than chat",
  description:
    "Six capabilities, one agent: it plans, acts with its tools, checks its own work and hands you the result. What it does — and what it refuses to do — written on every card.",
  alternates: { canonical: "/agent" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "ZIN AI AGENT",
    description: "Six capabilities, one agent. Plans, acts, checks, delivers — and says what it cannot do.",
    url: "/agent",
    type: "website",
  },
};

export default async function AgentPage() {
  const lang = await getLang();
  const copy = AGENT[lang];
  const rtl = dirOf(lang) === "rtl";
  /* Les trois derniers nombres sont lus, pas devinés : les capacités sont les cartes de la page, les
     portiers sont ceux que `scripts/gates.py` a réellement comptés (src/atlas/gates.json), et les
     outils viennent du registre — compté par le portier `audit_agent.py`, qui refuse un chiffre qui
     ne correspond pas au dépôt. */
  const counts = [TOOLS.length, copy.cards.length, Number(gates.total ?? 0), gates.perGate ? Object.keys(gates.perGate).length : 0];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ZIN AI AGENT",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: copy.lead,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: copy.closeLead },
    featureList: copy.cards.map((card) => `${card.name} — ${card.line}`),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="agent" lang={lang} />
      <main>
        <AgentBoard copy={copy} lang={lang} counts={counts} />
      </main>
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
