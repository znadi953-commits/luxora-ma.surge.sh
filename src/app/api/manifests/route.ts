import { NextResponse } from "next/server";

import { unsoldKinds } from "@/services/manifest-data";
import { allManifests, manifestDrift } from "@/services/manifests";

/* /api/manifests — les neuf offres, telles que le studio se les autorise.
 *
 * Public et gratuit, comme le plan de l'atelier : ce n'est ni un secret ni une ressource rare,
 * c'est la règle du studio. Un client, un agent, un futur employé peut la lire et vérifier qu'une
 * promesse faite en réunion tient dans le manifeste.
 *
 * `drift` est la partie qui compte : si elle n'est pas vide, une offre nomme un outil inexistant,
 * ou un livrable de l'atelier n'appartient à aucune offre — donc le catalogue ment quelque part.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const drift = manifestDrift();
  const unsold = unsoldKinds();
  const offers = allManifests();
  return NextResponse.json({
    offers,
    count: offers.length,
    drift,
    unsold,
    honest: drift.length === 0,
    note:
      drift.length === 0
        ? `Les neuf offres tiennent dans leurs manifestes : chaque outil nommé existe, chacune dit ce qu'elle refuse et à quoi elle s'arrête.${unsold.length ? ` Non vendus, donc offerts : ${unsold.join(", ")}.` : ""}`
        : "Une ou plusieurs offres ne tiennent pas dans leur manifeste — voir `drift`, ligne par ligne.",
  });
}
