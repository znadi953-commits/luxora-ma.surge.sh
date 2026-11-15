import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ROLES } from "@/bureau/roles";
import { PHASES, fillCount } from "@/bureau/saas";
import { BureauClient } from "@/bureau-ui/bureau-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/bureau-ui/bureau.css";

/* /bureau — le studio comme un bureau : six agents, un receveur de fiches, un guichet client.
 *
 * Six agents (architecture, recherche, code, travail, mémoire, génératif) et un receveur : c'est lui
 * qui prend la fiche — une idée, un prompt, un plan, du code — la découpe, l'envoie au bon agent et
 * rend un reçu avec une empreinte. Chaque agent dit aussi ce qu'il ne fait pas, avant qu'on le lui
 * demande. Le rendu est côté serveur : missions et limites sont lisibles sans JavaScript.
 */

/* Le plan SaaS, dans les trois langues de la page. Il était écrit en français au milieu d'une page
 * qui parle aussi anglais et arabe (avec RTL) : un bloc non traduit dans une page traduite, c'est un
 * trou que le visiteur arabophone voit tout de suite. */
const SAAS = {
  fr: {
    titre: "Le plan SaaS — une phase par agent",
    lead1: "Le brief est découpé en",
    lead2: "phases. Chaque phase a",
    lead3: "un seul propriétaire",
    lead4: "dans le bureau, et chaque tâche porte un critère d'acceptation vérifiable — « un utilisateur crée un devis en moins de 60 s sur un Android 9 », pas « ça marche ».",
    lead5: "chiffres",
    lead6: "restent écrits",
    lead7: ": prix, tarifs des fournisseurs, obligations légales. Aucun n'a été inventé.",
    phase: "Phase",
    owner: "Propriétaire",
    tasks: "Tâches",
    fill: "[to fill]",
    go: "GO : 3 personnes sur 10 demandent l'accès sans qu'on le propose.",
    stop: "STOP : moins de 2 retours à J7 sur les 10 premiers utilisateurs.",
  },
  en: {
    titre: "The SaaS plan — one phase per agent",
    lead1: "The brief is cut into",
    lead2: "phases. Each phase has",
    lead3: "exactly one owner",
    lead4: "in the office, and every task carries a checkable acceptance criterion — “a user creates a quote in under 60 s on an Android 9”, not “it works”.",
    lead5: "figures",
    lead6: "are still written as",
    lead7: ": prices, supplier rates, legal duties. None was invented.",
    phase: "Phase",
    owner: "Owner",
    tasks: "Tasks",
    fill: "[to fill]",
    go: "GO: 3 people out of 10 ask for access without being offered it.",
    stop: "STOP: fewer than 2 returns at day 7 across the first 10 users.",
  },
  ar: {
    titre: "خطة SaaS — مرحلة لكل وكيل",
    lead1: "الموجز مقسّم إلى",
    lead2: "مراحل. كل مرحلة لها",
    lead3: "مسؤول واحد فقط",
    lead4: "في المكتب، وكل مهمة تحمل معيار قبول قابلًا للتحقق — «مستخدم ينشئ عرضًا في أقل من 60 ثانية على أندرويد 9»، لا «هي خدامة».",
    lead5: "أرقام",
    lead6: "ما زالت مكتوبة",
    lead7: ": الأثمنة، وأسعار المزوّدين، والالتزامات القانونية. ولا واحد منها مُختلق.",
    phase: "المرحلة",
    owner: "المسؤول",
    tasks: "المهام",
    fill: "[to fill]",
    go: "GO: ثلاثة من عشرة يطلبون الوصول دون أن يُعرض عليهم.",
    stop: "STOP: أقل من عائدين في اليوم السابع من أول عشرة مستخدمين.",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].bureau;
  return { title: m.title, description: m.description, robots: { index: true, follow: true }, alternates: { canonical: "/bureau" } };
}

export const dynamic = "force-dynamic";

export default async function BureauPage() {
  const lang = await getLang();
  const rtl = dirOf(lang) === "rtl";
  const saas = SAAS[lang];

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Le bureau du studio — six agents, un receveur de fiches, un guichet",
    numberOfItems: ROLES.length,
    itemListElement: ROLES.map((role, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${role.name} — ${role.title.fr}`,
      description: role.mission.fr,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="bureau" lang={lang} />
      <main className="zbu-page">
        <header className="zbu-head">
          <p className="zbu-eyebrow">Le bureau · six agents, un receveur, un guichet</p>
          <h1>Une architecture, une recherche, du code, un agent qui travaille, une mémoire, une plume — quelqu&apos;un pour recevoir la fiche, et un guichet pour le prix.</h1>
          <p className="zbu-lead">
            Vous entrez avec une fiche — une idée, un prompt, un plan, du code. Le receveur la découpe,
            calcule son empreinte, dit à qui chaque ligne s&apos;adresse, puis la lance pour de vrai :
            un agent, une fonction du dépôt, un contrôle par étape. Ce qui échoue s&apos;arrête là et
            le dit. Les chiffres sortent du catalogue ; le seul agent qui parle à un modèle (la plume)
            étiquette son texte comme venant d&apos;un modèle, et va jusqu&apos;à mettre le modèle en
            défaut face au catalogue.
          </p>
        </header>

        {/* Le plan SaaS, lisible sans JavaScript : huit phases, un propriétaire chacune, et le nombre
            de chiffres encore [to fill] — c'est-à-dire ce que personne n'a vérifié et que la page
            refuse d'inventer. */}
        <section className="zbu-saas" aria-labelledby="zbu-saas-title">
          <h2 id="zbu-saas-title">{saas.titre}</h2>
          <p className="zbu-saas-lead">
            {saas.lead1} {PHASES.length} {saas.lead2} <b>{saas.lead3}</b> {saas.lead4}{" "}
            <b>{fillCount()} {saas.lead5}</b> {saas.lead6} <code>[to fill]</code> {saas.lead7}
          </p>
          <div className="zbu-saas-table" role="table">
            <div className="zbu-saas-row zbu-saas-head" role="row">
              <span role="columnheader">{saas.phase}</span>
              <span role="columnheader">{saas.owner}</span>
              <span role="columnheader">{saas.tasks}</span>
              <span role="columnheader">{saas.fill}</span>
            </div>
            {PHASES.map((phase) => (
              <div className="zbu-saas-row" role="row" key={phase.id} data-phase={phase.id}>
                <span role="cell">
                  <b>
                    P{phase.num} · {phase.title[lang]}
                  </b>
                  <br />
                  <small>{phase.mission[lang]}</small>
                </span>
                <span role="cell">{ROLES.find((role) => role.id === phase.owner)?.name}</span>
                <span role="cell">{phase.tasks.length}</span>
                <span role="cell">{phase.fill.length}</span>
              </div>
            ))}
          </div>
          <p className="zbu-saas-signals">
            <span className="is-go">●</span> {saas.go} <span className="is-stop">●</span> {saas.stop}
          </p>
        </section>

        <BureauClient lang={lang} />

        <section className="zbu-foot">
          <h2>Ce que ce bureau n&apos;est pas</h2>
          <p>
            Ce ne sont ni des employés ni des modèles : ce sont six interfaces vers des fonctions du
            dépôt. L&apos;architecte lit les outils qui existent, la chercheuse ouvre des liens réels,
            le codeur applique des règles écrites, l&apos;agent en travail sonde le site, la mémoire
            cite des fichiers datés. Le receveur ne fait qu&apos;une chose de plus : découper et
            distribuer — et il refuse une fiche dont aucune ligne n&apos;est adressable, en montrant
            ce qui l&apos;est.
          </p>
          <p>
            Le modèle n&apos;a qu&apos;un droit : désigner un agent, une commande et une offre
            <em> dans une liste fermée</em>. Il ne calcule aucun prix, ne cite aucun délai, n&apos;écrit
            aucune ligne des autres réponses : tout ce qui est chiffré sort de{" "}
            <code>src/bureau/execute.ts</code>. La seule exception est nommée : la plume écrit, et
            chaque réponse qu&apos;elle rend porte la mention « écrit par un modèle ». S&apos;il ne
            répond pas — panne, quota, quatorze secondes — la page le dit (« mots-clés ») au lieu de
            laisser croire qu&apos;un modèle a compris.
          </p>
          <p>
            Pour un travail avec outils, budget et trace : <a href="/atelier">l&apos;atelier</a>. Pour
            la démonstration dessinée : <a href="/tableau">le tableau</a>. Pour les visages et la
            voix : <a href="/equipe">l&apos;équipe</a>.
          </p>
        </section>
      </main>
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
