/* L'atlas — le studio en une planche.
 *
 * Les quatre références que le client a collées sont toutes des planches : une liste numérotée, un
 * tableau à trois colonnes où chaque ligne porte son propre dessin, un schéma annoté avec sa légende,
 * et un flux vertical à connecteurs pointillés. Ce qu'elles ont en commun : rien n'y est décoratif,
 * chaque trait veut dire quelque chose, et la couleur sert de légende.
 *
 * Cette page reprend les quatre procédés — pas leur palette, pas leurs sujets — et les applique à ce
 * que le studio fait vraiment. Chaque chiffre porte sa date et sa porte ; chaque nœud mène à la page
 * qui le prouve ; chaque couche porte son dessin.
 *
 * Rien ici n'est une image : les trois bandes, les neuf nœuds, les sept vignettes du tableau et le
 * flux sont dessinés en SVG et en CSS, dans le trait déjà utilisé partout sur le site.
 */

import type { LayerId } from "@/automation/automation";
import gates from "./gates.json";

export type ZoneId = "vous" | "studio" | "web";

export type Zone = { id: ZoneId };

export const ZONES: Zone[] = [{ id: "vous" }, { id: "studio" }, { id: "web" }];

export type NodeId =
  | "brief"
  | "comptes"
  | "votreSite"
  | "perimetre"
  | "audit"
  | "construction"
  | "preuve"
  | "google"
  | "messages";

export type MapNode = {
  id: NodeId;
  zone: ZoneId;
  /** dans la boîte de 1000 × 420 du dessin */
  x: number;
  y: number;
  w: number;
  /** la page qui prouve ce nœud, quand il y en a une */
  href?: string;
};

export const NODES: MapNode[] = [
  { id: "brief", zone: "vous", x: 24, y: 48, w: 168, href: "/services#demande" },
  { id: "comptes", zone: "vous", x: 24, y: 176, w: 168 },
  { id: "votreSite", zone: "vous", x: 24, y: 304, w: 168, href: "/diagnostic" },
  { id: "perimetre", zone: "studio", x: 400, y: 32, w: 186, href: "/perimetre" },
  { id: "audit", zone: "studio", x: 400, y: 150, w: 186, href: "/diagnostic" },
  { id: "construction", zone: "studio", x: 400, y: 268, w: 186, href: "/automatisation" },
  { id: "preuve", zone: "studio", x: 400, y: 360, w: 186, href: "/tools" },
  { id: "google", zone: "web", x: 796, y: 76, w: 180, href: "/sequence" },
  { id: "messages", zone: "web", x: 796, y: 238, w: 180, href: "/delivrabilite" },
];

/** Chaque trait est une dépendance réelle : si le premier nœud n'existe pas, le second ne reçoit rien. */
export const EDGES: { from: NodeId; to: NodeId }[] = [
  { from: "brief", to: "perimetre" },
  { from: "brief", to: "audit" },
  { from: "comptes", to: "construction" },
  { from: "votreSite", to: "audit" },
  { from: "perimetre", to: "audit" },
  { from: "audit", to: "construction" },
  { from: "construction", to: "votreSite" },
  { from: "construction", to: "preuve" },
  { from: "preuve", to: "google" },
  { from: "preuve", to: "messages" },
];

/** Les trois bandes, en coordonnées du même dessin. */
export const BANDS: { zone: ZoneId; x: number; w: number }[] = [
  { zone: "vous", x: 8, w: 216 },
  { zone: "studio", x: 300, w: 386 },
  { zone: "web", x: 760, w: 232 },
];

export const MAP = { w: 1000, h: 470 } as const;

/** hauteur d'un nœud, en unités du même dessin — le client s'en sert pour placer les traits */
export const NODE_H = 76;

/** Le tableau en trois colonnes — le procédé de la planche « réseaux de neurones ». */
export const TABLE_ROWS: { id: LayerId; href: string }[] = [
  { id: "trigger", href: "/automatisation" },
  { id: "actions", href: "/automatisation" },
  { id: "errors", href: "/automatisation" },
  { id: "retry", href: "/automatisation" },
  { id: "alert", href: "/automatisation" },
  { id: "trace", href: "/automatisation" },
  { id: "gate", href: "/perimetre" },
];

export type StepId = "ecrire" | "cadrer" | "construire" | "livrer" | "prouver";

/** Le flux vertical, avec ses connecteurs pointillés et ses renvois. */
export const STEPS: { id: StepId; href: string }[] = [
  { id: "ecrire", href: "/services#demande" },
  { id: "cadrer", href: "/perimetre" },
  { id: "construire", href: "/automatisation" },
  { id: "livrer", href: "/delivrabilite" },
  { id: "prouver", href: "/tools" },
];

export type StatId = "offres" | "couches" | "agents" | "controls";

/* Les chiffres, avec leur date et leur porte.
 *
 * Le total des vérifications n'est pas écrit ici : il est importé de gates.json, que
 * scripts/gates.py réécrit en lançant les huit portes. Un nombre tapé à la main vieillit sans qu'on
 * le voie ; celui-ci ne peut pas mentir, et l'audit de l'atlas relit le même fichier. */
export const STATS: { id: StatId; value: number; href: string; measured: string }[] = [
  { id: "offres", value: 9, href: "/services", measured: "" },
  { id: "couches", value: 7, href: "/automatisation", measured: "" },
  { id: "agents", value: 3, href: "/diagnostic", measured: "" },
  { id: "controls", value: gates.total, href: "/perimetre", measured: gates.countedAt },
];

/** La clé en bas de planche : ce que veulent dire la couleur et le trait. */
export type KeyId = "zoneVous" | "zoneStudio" | "zoneWeb" | "dependance" | "constat";

export const KEY: KeyId[] = ["zoneVous", "zoneStudio", "zoneWeb", "dependance", "constat"];
