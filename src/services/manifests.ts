import { getTool } from "@/agent/tools";
import { SPECS } from "@/atelier/missions";
import { KINDS, type Kind } from "@/atelier/types";

import { SERVICES, type ServiceId } from "./catalog";
import { MANIFESTS, type Manifest } from "./manifest-data";

/* Les manifestes — une offre ne fait que ce que son manifeste déclare.
 *
 * Pourquoi ce fichier existe : `/services` dit un prix, l'atelier dit des outils, et rien ne
 * garantissait que les deux parlent de la même chose. Un agent peut alors promettre « du SEO à
 * 300 MAD » ou « un APK » sans qu'aucune ligne du dépôt ne le contredise.
 *
 * Un manifeste répond, pour chaque offre, à quatre questions et rien de plus :
 *   1. quels livrables de l'atelier cette offre recouvre (`kinds`) ;
 *   2. quels outils réels elle appelle (`tools` — vérifiés dans le registre, jamais inventés) ;
 *   3. ce que le client doit apporter pour que ça démarre (`accepts`) ;
 *   4. ce qui fait qu'on refuse ou qu'on re-tarife (`refuses`), et le critère qui décide que
 *      c'est fini (`acceptance`).
 *
 * Le prix et le délai ne sont PAS recopiés ici : ils sont lus dans `catalog.ts`. C'est le point
 * important — deux fichiers qui portent le même prix finissent toujours par se contredire.
 */

export type { Manifest };
export { MANIFESTS };
/** the manifest for one offer, with the price read from the catalog — never copied */
export function manifestOf(id: ServiceId) {
  const service = SERVICES.find((entry) => entry.id === id);
  const manifest = MANIFESTS[id];
  if (!service) return null;
  return {
    ...manifest,
    name: service.name,
    price: service.price,
    priceNote: service.priceNote,
    days: service.days,
    /** the tools actually behind the offer, with what the registry says about each */
    resolved: manifest.tools.map((name) => ({ name, real: Boolean(getTool(name)) })),
  };
}

export function allManifests() {
  return SERVICES.map((service) => manifestOf(service.id)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
}

/** the tools a deliverable kind runs, straight from the atelier's own table */
export function toolsForKind(kind: Kind): string[] {
  const spec = SPECS[kind];
  return spec.tool ? [spec.tool] : [];
}

/** everything that would make a manifest a lie — empty when the file is honest */
export function manifestDrift(): string[] {
  const drift: string[] = [];
  for (const service of SERVICES) {
    const manifest = MANIFESTS[service.id];
    if (!manifest) {
      drift.push(`${service.id} : aucun manifeste`);
      continue;
    }
    if (manifest.id !== service.id) drift.push(`${service.id} : le manifeste parle de ${manifest.id}`);
    if (service.price > 0 && !manifest.tools.length) {
      drift.push(`${service.id} : vendu ${service.price} MAD sans un seul outil nommé`);
    }
    for (const tool of manifest.tools) {
      if (!getTool(tool)) drift.push(`${service.id} : l'outil « ${tool} » n'existe pas dans le registre`);
    }
    for (const kind of manifest.kinds) {
      if (!KINDS.includes(kind)) drift.push(`${service.id} : le livrable « ${kind} » n'existe pas dans l'atelier`);
    }
    if (!manifest.acceptance.trim()) drift.push(`${service.id} : aucun critère d'acceptation`);
    if (!manifest.refuses.length) drift.push(`${service.id} : ne refuse rien, donc promet tout`);
  }
  return drift;
}
