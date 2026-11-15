import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { CREW } from "@/equipe/crew";
import { EquipeClient } from "@/equipe-ui/equipe-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/equipe-ui/equipe.css";

/* /equipe — les quatre agents, avec un visage.
 *
 * Une page de visages n'est utile que si les visages font quelque chose : chaque bouton déclenche une
 * vraie fonction du dépôt (/api/equipe), et chaque carte dit ce que l'agent sait faire **et ce qu'il
 * ne sait pas**. Le HTML est rendu côté serveur : les noms, les rôles et les limites sont lisibles
 * sans JavaScript, et les visages sont des fichiers du dépôt.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].crew;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/equipe" },
  };
}

export const dynamic = "force-dynamic";

export default async function EquipePage() {
  const lang = await getLang();
  const rtl = dirOf(lang) === "rtl";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "L'équipe du studio",
    numberOfItems: CREW.length,
    itemListElement: CREW.map((agent, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${agent.name} — ${agent.role.fr}`,
      description: agent.can.fr,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="equipe" lang={lang} />

      <main className="zeq-page">
        <header className="zeq-head">
          <p className="zeq-eyebrow">L&apos;équipe · four agents, four real jobs</p>
          <h1>Quatre visages. Quatre fonctions. Aucune invention.</h1>
          <p className="zeq-lead">
            Chaque agent ci-dessous exécute une fonction qui existe dans le dépôt de ce studio — pas un
            modèle qui improvise. Donnez-lui un ordre : la bulle affiche le résultat réel, et peut le
            lire à voix haute en français, en anglais ou en arabe.
          </p>
        </header>

        <EquipeClient lang={lang} />

        <section className="zeq-foot">
          <h2>Ce que ces quatre visages ne sont pas</h2>
          <p>
            Ce ne sont pas des personnes, et ce ne sont pas des modèles de langage. Ce sont quatre
            interfaces vers quatre fonctions : la recherche et le tri de l&apos;atelier, le routeur du
            guichet, la santé du site, et le catalogue des neuf offres. La voix est une synthèse —
            correcte en français, en anglais et en arabe, et volontairement absente en darija.
          </p>
          <p>
            Pour un vrai travail avec outils, budget et trace, ouvrez <a href="/atelier">l&apos;atelier</a>.
            Pour le prix d&apos;une offre, <a href="/services">la liste</a>. Pour savoir où le studio
            s&apos;arrête, <a href="/echelle">l&apos;échelle</a>.
          </p>
        </section>
      </main>

      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
