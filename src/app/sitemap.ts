import type { MetadataRoute } from "next";

import { canonicalOrigin } from "@/origin";

/** Only the pages a stranger can open are listed: the studio itself is behind the sign-in wall,
 *  and a search result that lands on a redirect is a bad result. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await canonicalOrigin();
  const lastModified = new Date();

  return [
    { url: `${origin}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/signup`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    /* the three pages a client reads before deciding. They were public since T156 and absent from
       this file — a sitemap that lists the legal pages and not the price list answers the wrong
       question. Only pages a stranger can open belong here, and these three pass that test. */
    /* la page de l'agent : la première qu'un visiteur doit pouvoir lire, avec ses limites écrites */
    { url: `${origin}/agent`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${origin}/services`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    /* /plans : les packs en MAD demandés par le propriétaire (2026-11-30) — la page qu'un client
       ouvre quand il veut un prix clair avant le catalogue détaillé. */
    { url: `${origin}/plans`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/orchestration`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/connecter`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/inside`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/sequence`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    /* /guichet: the desk that answers from the price list. It is the page a client opens when he
       has one question and no time, so a crawler should find it beside the price list itself. */
    { url: `${origin}/atelier`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    /* /convert : un outil public déterministe, avec sa matrice et ses limites dans le HTML. */
    { url: `${origin}/convert`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/system`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${origin}/ceo`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/guichet`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/perimetre`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/delivrabilite`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/caracteres`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/automatisation`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/architecture`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/guide`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/atlas`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${origin}/diagnostic`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    /* /echelle : où le studio s'arrête, avec ses preuves. C'est la page qui désarme la question
       « est-ce que vous faites de l'IA ? » — elle mérite d'être trouvée. */
    { url: `${origin}/echelle`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    /* /tableau : ce qu'une course produit, dessiné et calculé en direct — la preuve visuelle du
       travail, ouverte à un visiteur sans compte. */
    { url: `${origin}/tableau`, lastModified, changeFrequency: "daily", priority: 0.8 },
    /* /equipe : les quatre visages et leurs fonctions. Une page publique, avec des actions en
       lecture seule — c'est la démonstration la plus directe du travail. */
    { url: `${origin}/equipe`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    /* /bureau : cinq rôles, cinq guichets de commande, un journal. Le directeur distribue la demande
       aux quatre autres — la démonstration la plus proche de ce qu'un client fait vraiment. */
    { url: `${origin}/bureau`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    /* /travail : trois étapes gratuites, sans compte — un CV noté, de vraies offres, un dossier.
       C'est la page qui peut amener quelqu'un qui ne cherche pas un site mais un emploi ; elle a sa
       place ici pour la même raison que la liste de prix. */
    { url: `${origin}/travail`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${origin}/lead-catcher`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/site-doctor`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${origin}/system`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/tier1`, lastModified, changeFrequency: "weekly", priority: 0.92 },
    { url: `${origin}/nexus`, lastModified, changeFrequency: "weekly", priority: 0.98 },
    { url: `${origin}/login`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/terms`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${origin}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${origin}/refunds`, lastModified, changeFrequency: "yearly", priority: 0.2 },
  ];
}
