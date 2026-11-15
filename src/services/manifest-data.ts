import { KINDS, type Kind } from "@/atelier/types";

import type { ServiceId } from "./catalog";

/* Les manifestes, en données pures — aucun import du registre d'outils.
 *
 * Pourquoi séparer : `src/atelier/run.ts` a besoin de savoir si un livrable appartient à une offre,
 * et il doit rester testable hors ligne (ni base, ni clé, ni registre). Les données vivent donc ici,
 * et le contrôle — « est-ce que cet outil existe vraiment ? » — vit dans `manifests.ts`, qui peut,
 * lui, lire `src/agent/tools.ts`.
 */

export type Manifest = {
  id: ServiceId;
  /** the atelier kinds this offer covers. Empty = the offer is delivered by hand, and it says so */
  kinds: Kind[];
  /** real tool names from src/agent/tools.ts; [] only when the work is entirely human */
  tools: string[];
  /** what the client must bring for the work to start */
  accepts: string[];
  /** when the studio refuses, re-scopes or re-prices */
  refuses: string[];
  /** the check that decides the work is done — not a feeling */
  acceptance: string;
};

export const MANIFESTS: Record<ServiceId, Manifest> = {
  audit: {
    id: "audit",
    kinds: [],
    tools: ["seo_audit", "security_audit", "design_review", "verify"],
    accepts: ["l'adresse d'un site déjà en ligne", "un accès en lecture", "l'autorisation de sonder"],
    refuses: [
      "un site qui n'est pas le vôtre, ou dont vous ne pouvez pas prouver la propriété",
      "un test d'intrusion : ce n'est pas un pentest, et le rapport ne le prétendra pas",
      "une note inventée quand une sonde échoue — un contrôle raté est écrit comme raté",
    ],
    acceptance: "chaque constat porte la preuve observée (en-tête, réponse, capture) et une gravité",
  },
  content: {
    id: "content",
    kinds: ["text"],
    tools: ["web_search", "read_deep", "study_vault", "brain_search"],
    accepts: ["le sujet et le but en une phrase", "la langue (fr, en, ar)", "les sources déjà en votre possession, si elles existent"],
    refuses: [
      "un chiffre qui ne soit dans une source citée",
      "un article qui ne dit pas ce que la source ne prouve pas",
      "la publication automatique : l'écriture est livrée, la mise en ligne reste votre geste",
    ],
    acceptance: "trente pièces livrées, chacune avec titre, chapeau, sections et la ligne de ce qu'elle ne prouve pas",
  },
  site: {
    id: "site",
    kinds: ["site"],
    tools: ["web_search", "build_website", "design_review", "verify", "seo_audit"],
    accepts: ["le métier et la ville", "les prix ou la fourchette", "le moyen de vous joindre"],
    refuses: [
      "un site qui prétend avoir des clients qu'il n'a pas",
      "un stock d'images volées : les visuels viennent d'un outil nommé, ou du client",
      "une dépendance externe qui casse la page quand elle tombe",
    ],
    acceptance: "la page répond 200, passe design_review et verify, et le prix est visible sans défiler",
  },
  "site-content": {
    id: "site-content",
    kinds: ["site", "text", "image"],
    tools: ["web_search", "build_website", "generate_image", "design_review", "verify", "seo_audit"],
    accepts: ["tout ce que « site » demande", "la matière du premier mois : offres, ton, preuves"],
    refuses: [
      "deux fois le même prix dans le même dossier : l'arithmétique est écrite dans l'offre",
      "des couvertures présentées comme des photos de terrain",
    ],
    acceptance: "le site répond 200, les cinq couvertures sont livrées, la séance de 45 minutes est datée",
  },
  app: {
    id: "app",
    kinds: ["app"],
    tools: ["scaffold", "build_website", "verify"],
    accepts: ["les écrans dont vous avez besoin, en une liste", "qui s'en sert, et sur quel téléphone"],
    refuses: [
      "un APK signé : il exige un JDK, le SDK Android et un keystore — le studio livre le squelette, la coquille PWA et le brief de passation",
      "une promesse de publication sur les stores",
    ],
    acceptance: "le projet se construit, les écrans demandés existent, et la liste de ce qui reste est écrite",
  },
  video: {
    id: "video",
    kinds: ["video", "film"],
    tools: ["generate_video", "make_film", "stock_footage", "compose_music"],
    accepts: ["le sujet et le format (9:16, 16:9)", "la durée voulue", "l'usage : réseau, site, écran en boutique"],
    refuses: [
      "un rendu présenté comme tourné sur place",
      "un visage réel généré : une personne identifiables n'est pas un plan d'illustration",
    ],
    acceptance: "le fichier est lisible, la durée annoncée est tenue, la source de chaque plan est nommée",
  },
  identity: {
    id: "identity",
    kinds: ["image"],
    tools: ["generate_image", "design_review", "design_screen"],
    accepts: ["le nom, l'activité, trois mots de caractère", "les couleurs déjà en usage, s'il y en a"],
    refuses: [
      "un logo copié d'une marque existante, même « pour l'idée »",
      "des fichiers vectoriels prétendument fournis si seuls des PNG sont livrés",
    ],
    acceptance: "les déclinaisons sont livrées dans les formats annoncés, et le contraste est contrôlé",
  },
  training: {
    id: "training",
    kinds: [],
    tools: ["delegate", "skill_scan"],
    accepts: ["le métier que vous voulez outiller", "une personne qui suivra la séance"],
    refuses: [
      "une formation à un outil que le studio n'utilise pas lui-même",
      "un support qui présente le guichet comme un modèle de langage : il est à règles, et il le dit",
    ],
    acceptance: "la personne repart avec au moins une tâche automatisée et exécutée devant elle",
  },
  campaign: {
    id: "campaign",
    kinds: ["text", "image"],
    tools: ["generate_image", "speak", "build_website", "instagram"],
    accepts: ["la liste ou l'audience", "l'offre et la date", "le canal (e-mail, Instagram, WhatsApp)"],
    refuses: [
      "l'envoi à une liste achetée",
      "une promesse de résultat chiffré sur les ouvertures ou les ventes",
    ],
    acceptance: "les pièces sont datées, la séquence est écrite, et ce qui sera mesuré est nommé avant l'envoi",
  },
};

/** Les livrables que l'atelier sait produire sans qu'aucune offre ne les vende. Ce n'est pas un
 *  mensonge — c'est l'inverse : le plan de l'atelier et le code exécuté sont offerts, pas facturés.
 *  La liste est publiée pour que personne ne découvre la différence après avoir payé. */
export function unsoldKinds(): Kind[] {
  const covered = new Set(Object.values(MANIFESTS).flatMap((manifest) => manifest.kinds));
  return KINDS.filter((kind) => !covered.has(kind));
}
