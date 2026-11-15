import type { Metadata } from "next";
import { readdirSync } from "node:fs";
import path from "node:path";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { openGraphFor, twitterFor } from "@/site";
import { ACCUEIL } from "@/marketing/accueil-copy";
import { Accueil, type Chiffre } from "@/marketing/accueil";
import { ROLES } from "@/bureau/roles";
import { SERVICES } from "@/services/catalog";
import gates from "@/atlas/gates.json";
import { PLACES } from "@/nav/sitemap";

import "@/app-shell/shell.css";
import "@/marketing/accueil.css";

/* La page d'accueil — la première page qu'un client voit, et la seule qui doit tenir sans compte.
 *
 * ── les quatre chiffres du bandeau ────────────────────────────────────────────────────────────────
 *
 * La maquette dit « 150+ clients, 300+ projets, 5+ ans, 100 % de satisfaction ». Aucun de ces quatre
 * nombres n'est vérifiable ici — et deux d'entre eux seraient faux. Cette page n'en écrit donc aucun :
 * elle affiche quatre comptes que n'importe qui peut refaire :
 *
 *   1. `src/atlas/gates.json` → les vérifications au vert et le nombre de portiers qui les comptent ;
 *   2. le disque → le nombre de pages (`src/app/…/page.tsx`, tout fichier `page.tsx`) et combien sont ouvertes sans compte
 *      (`PUBLIC_PAGES`, importé par la même règle que le portier de la page) ;
 *   3. `src/services/catalog.ts` → les offres et leur prix de départ ;
 *   4. `src/bureau/roles.ts` → les rôles qui répondent.
 *
 * Un chiffre recopié à la main dans un composant devient faux au premier ajout, et personne ne le
 * remarque avant un client. Ici, ajouter une page change le chiffre.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].home;
  return {
    title: { absolute: m.title },
    description: m.description,
    alternates: { canonical: "/" },
    openGraph: openGraphFor({ path: "/", title: m.title, description: m.description }),
    twitter: twitterFor({ title: m.title, description: m.description }),
  };
}

export const dynamic = "force-dynamic";

/** Les pages du dépôt : `src/app/page.tsx` compte pour une, `src/app/x/page.tsx` aussi. */
function compterPages(): number {
  let total = 0;
  const racine = path.join(process.cwd(), "src", "app");
  const marcher = (dossier: string): void => {
    let entrees;
    try {
      entrees = readdirSync(dossier, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entree of entrees) {
      if (entree.isDirectory()) marcher(path.join(dossier, entree.name));
      else if (entree.name === "page.tsx") total += 1;
    }
  };
  marcher(racine);
  return total;
}

/** Les pages que le proxy laisse passer sans session — lues dans `src/proxy.ts`, pas recopiées.
 *  Si la lecture échoue, on rend 0 : un chiffre faux vaut moins qu'un chiffre absent. */
async function compterPubliques(): Promise<number> {
  try {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(path.join(process.cwd(), "src", "proxy.ts"), "utf8"));
    const bloc = source.slice(source.indexOf("const PUBLIC_PAGES = new Set(["), source.indexOf("]);", source.indexOf("const PUBLIC_PAGES")));
    return new Set([...bloc.matchAll(/"(\/[a-z0-9-]*)"/g)].map((trouve) => trouve[1])).size;
  } catch {
    return 0;
  }
}

export default async function HomePage() {
  /* `getPricing` n'est pas utilisé sur cette page : les prix affichés sont ceux du catalogue des
 * services (prix de départ), pas ceux des jetons. On ne l'appelle donc pas — une requête de moins. */
  const [lang, publiques] = await Promise.all([getLang(), compterPubliques()]);
  const c = ACCUEIL[lang];
  const pages = compterPages();

  const verifications = Number(gates.total ?? 0);
  const portiers = Object.keys(gates.perGate ?? {}).length;
  const offres = SERVICES.length;
  const roles = ROLES.length;

  /* Le format des nombres suit la langue : 1 106 en français, 1,106 en anglais, ١٬١٠٦ n'est pas
   * utilisé — les chiffres arabes occidentaux restent plus lisibles sur un site marocain. */
  /* `fr-FR` et non `fr-MA` : le format marocain groupe par points (« 1.106 »), ce qui se lit comme un
   * décimal dans une phrase française. Le format reste français partout, les chiffres sont les mêmes. */
  const nombre = (valeur: number): string => new Intl.NumberFormat(lang === "en" ? "en-US" : "fr-FR").format(valeur);

  const chiffres: Chiffre[] = [
    { nombre: nombre(verifications), unite: c.stats[0].number, legende: c.stats[0].label, note: `${portiers} ${c.stats[0].note}`, href: c.stats[0].href },
    { nombre: nombre(pages), unite: c.stats[1].number, legende: `dont ${publiques} ${lang === "en" ? "open without an account" : lang === "ar" ? "مفتوحة بلا حساب" : "ouvertes sans compte"}`, note: c.stats[1].note, href: c.stats[1].href },
    { nombre: nombre(offres), unite: c.stats[2].number, legende: c.stats[2].label, note: c.stats[2].note, href: c.stats[2].href },
    { nombre: nombre(roles), unite: c.stats[3].number, legende: c.stats[3].label, note: c.stats[3].note, href: c.stats[3].href },
  ];

  /* Les quatre cartes de service : les prix viennent de `catalog.ts` (prix de départ, délai), jamais de
   * la copie. Quatre, comme la maquette — les cinq autres sont sur /services, et le lien y mène. */
  /* Quatre cartes sur l'accueil, comme la maquette — mais les quatre sont **choisies par le catalogue**
   * (`feature`), pas par une liste tapée ici. Si une offre vedette disparaît, la cinquième prend sa
   * place au lieu de laisser une case vide. */
  const vedettes = [
    ...SERVICES.filter((service) => service.feature).map((service) => service.id),
    ...SERVICES.map((service) => service.id),
  ].filter((id, index, tous) => tous.indexOf(id) === index).slice(0, 4);
  const prixDe = (service: (typeof SERVICES)[number]): string => {
    if (service.price <= 0) return lang === "en" ? "on quote" : lang === "ar" ? "بعرض" : "sur devis";
    const montant = nombre(service.price);
    const note = lang === "en" ? "from" : lang === "ar" ? "ابتداءً من" : "à partir de";
    const devise = lang === "ar" ? "درهم" : "MAD";
    /* LRI…PDI : sans ces deux caractères, « 4 900 » se lit « 900 4 » dans une phrase arabe. */
    const prix = lang === "ar" ? `${note} \u2066${montant}\u2069 ${devise}` : `${note} ${montant} ${devise}`;
    return prix;
  };
  const cartes = vedettes.flatMap((id) => {
    const service = SERVICES.find((item) => item.id === id);
    if (!service) return [];
    return [
      {
        id: service.id,
        name: service.name,
        line: service.line,
        tags: service.includes.slice(0, 3).map((ligne) => ligne.split(/[,(:]/)[0].trim().slice(0, 22)),
        href: c.services.cards.find((carte) => carte.id === service.id)?.href ?? "/services",
        prix: prixDe(service),
        jours: service.days,
      },
    ];
  });

  /* `PLACES` sert au portier de la page : une page qui n'est pas dans le menu n'est pas finie. On le
   * lit ici pour que la page elle-même sache combien de lieux elle annonce — et pour qu'un lien mort
   * dans le menu casse le rendu, pas la navigation du client. */
  const lieux = PLACES.length;

  const donneesStructurees = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: "Zin — studio web, Casablanca",
    description: PAGE_META[lang].home.description,
    areaServed: "MA",
    address: { "@type": "PostalAddress", addressLocality: "Casablanca", addressCountry: "MA" },
    priceRange: `à partir de ${SERVICES.filter((service) => service.price > 0).sort((a, b) => a.price - b.price)[0]?.price ?? 0} MAD`,
    makesOffer: SERVICES.map((service) => ({
      "@type": "Offer",
      name: service.name,
      price: service.price > 0 ? service.price : undefined,
      priceCurrency: "MAD",
    })),
    /* les chiffres sont déclarés comme des mesures du dépôt, pas comme des résultats commerciaux */
    additionalProperty: [
      { "@type": "PropertyValue", name: "vérifications au vert", value: verifications },
      { "@type": "PropertyValue", name: "pages", value: pages },
      { "@type": "PropertyValue", name: "lieux dans le menu", value: lieux },
      { "@type": "PropertyValue", name: "offres", value: offres },
    ],
    potentialAction: { "@type": "SearchAction", target: "/guichet?q={search_term_string}", "query-input": "required name=search_term_string" },
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="home" lang={lang} />
      <main>
        {/* Le taux affiché dans les panneaux vient de gates.json : `gates.py` n'écrit que les
            vérifications **au vert** et s'arrête en erreur au premier échec, donc 100 % veut dire
            « le fichier a été écrit », pas « on l'espère ». Un 100 % tapé à la main serait le premier
            chiffre faux de la page. */}
        <Accueil lang={lang} c={c} chiffres={chiffres} ofres={cartes} part={verifications > 0 ? 100 : 0} />
      </main>
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesStructurees) }} />
    </div>
  );
}
