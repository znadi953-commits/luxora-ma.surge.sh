/* L'échelle — de « un modèle qui répond » à « une intelligence qui se dépasse ».

Ce fichier ne contient que les faits : quel barreau, dans quel état, avec quelle preuve vérifiable
dans ce dépôt. Les mots sont dans copy.ts, trois fois (fr, en, ar), et l'état n'est jamais deviné :
« atteint » veut dire qu'un portier le vérifie chaque nuit à la main, « partiel » qu'une partie
seulement existe, « hors de portée » qu'aucun studio ne peut le livrer, « spéculation » qu'il n'y a
pas de plan d'ingénierie derrière.

Règle : la preuve est un fichier ou une page, jamais une phrase. Si une preuve disparaît du dépôt,
le barreau doit descendre d'un cran — c'est tout l'intérêt d'écrire l'échelle dans le code.
 */

import gatesFile from "@/atlas/gates.json";
import { TOOLS } from "@/agent/tools";

/* Les deux chiffres de la page ne sont pas écrits à la main : ils sont **comptés** — les outils dans
 * le registre réel, les vérifications dans le fichier que les portiers écrivent. C'est ce qui empêche
 * la page de vieillir : le jour où le portier l'a attrapé, la page affichait encore 764 alors que le
 * dépôt en comptait 784. */
export const TOOL_COUNT = String(TOOLS.length);
export const GATE_TOTAL = String((gatesFile as { total?: number }).total ?? 0);

export type RungState = "atteint" | "partiel" | "hors-de-portee" | "speculation";

export type Rung = {
  /** l0 … l6, dans l'ordre : on ne saute pas un barreau pour aller vendre le dernier */
  id: string;
  state: RungState;
  /** ce qui existe, vérifiable dans ce dépôt, avec le chemin à ouvrir */
  evidence: { label: string; href?: string }[];
  /** les chiffres réels, recomptés par le portier — jamais décorés */
  numbers: { value: string; label: string }[];
};

export const RUNGS: Rung[] = [
  {
    id: "l0",
    state: "atteint",
    evidence: [
      { label: "src/free-stack (les modèles gratuits appelés)", href: "/architecture" },
      { label: "src/router (le choix du modèle par tâche)" },
    ],
    numbers: [
      { value: "0", label: "modèle entraîné ici" },
      { value: "empruntés", label: "les modèles" },
    ],
  },
  {
    id: "l1",
    state: "atteint",
    evidence: [
      { label: "src/agent/tools.ts — le registre unique", href: "/harness" },
      { label: "src/atelier/missions.ts — un outil nommé, jamais inventé", href: "/atelier" },
    ],
    numbers: [
      { value: TOOL_COUNT, label: "outils réels" },
      { value: "0", label: "outil inventé autorisé" },
    ],
  },
  {
    id: "l2",
    state: "partiel",
    evidence: [
      { label: "src/atelier/run.ts — sept étapes, audit, disjoncteur", href: "/atelier" },
      { label: "src/atelier/trail.ts — la piste par livrable", href: "/atelier" },
    ],
    numbers: [
      { value: "7", label: "étapes d'une course" },
      { value: "1", label: "modèle qui juge son travail" },
    ],
  },
  {
    id: "l3",
    state: "partiel",
    evidence: [
      { label: "src/agent/team.ts — les rôles" },
      { label: "src/agent/critic.ts — la critique avant l'envoi" },
      { label: "src/atelier/trail.ts — quel agent a produit quel fichier", href: "/atelier" },
    ],
    numbers: [
      { value: "5", label: "rôles séparés" },
      { value: "0", label: "coût attribué par rôle" },
    ],
  },
  {
    id: "l4",
    state: "partiel",
    evidence: [
      { label: "src/atelier/receipt.ts — le reçu d'exécution", href: "/atelier" },
      { label: "src/atelier/checkpoint.ts — la course reprenable", href: "/atelier" },
      { label: "src/services/manifests.ts — neuf manifestes", href: "/api/manifests" },
      { label: "src/events/bus.ts — déclencheurs idempotents" },
    ],
    numbers: [
      { value: "15", label: "portiers" },
      { value: GATE_TOTAL, label: "vérifications au vert" },
    ],
  },
  {
    id: "l5",
    state: "hors-de-portee",
    evidence: [
      { label: "src/atelier/score.ts — ce qu'on sait mesurer : une note, son arithmétique", href: "/atelier" },
    ],
    numbers: [
      { value: "0", label: "preuve publique d'AGI" },
      { value: "mesurable", label: "ce qu'on peut offrir" },
    ],
  },
  {
    id: "l6",
    state: "speculation",
    evidence: [{ label: "aucun plan d'ingénierie — donc aucune ligne de code ici" }],
    numbers: [
      { value: "—", label: "aucune preuve" },
      { value: "0", label: "budget proposé" },
    ],
  },
];

/** les quatre états, dans l'ordre où un lecteur les comprend */
export const STATES: RungState[] = ["atteint", "partiel", "hors-de-portee", "speculation"];

/** ce qui est vendable dans la liste des neuf offres, et ce qui ne le sera jamais */
export function sellable(): string[] {
  return ["l1", "l2", "l3", "l4"];
}
