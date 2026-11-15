/* Le guide express — la planche de référence rapide, comme la fiche d'aide qu'on colle au mur.
 *
 * Le procédé est celui d'une « job aid » : cinq blocs numérotés, deux colonnes, chaque bloc avec sa
 * couleur, ses icônes dessinées et ses listes à cocher — de quoi se servir du studio sans lire une
 * page entière. Ce qui change, c'est le contenu : ici, chaque étape mène à une page qui existe dans
 * ce dépôt, et chaque fonctionnalité nommée est une page qu'on peut ouvrir.
 *
 * Rien n'est une image : les icônes sont tracées en SVG, la maquette d'interface est du HTML, et les
 * listes sont du texte — donc lisibles par un lecteur d'écran, copiables, et traduisibles.
 */

export type WayId = "ecrire" | "joindre" | "demander" | "continuer";
export type ModeId = "diagnostic" | "contenu" | "sequence" | "automatisation" | "outils";
export type IssueId = "rien" | "acces" | "reponse";
export type PanelId = "pages" | "fil" | "comptes";

export const WAYS: WayId[] = ["ecrire", "joindre", "demander", "continuer"];
export const MODES: ModeId[] = ["diagnostic", "contenu", "sequence", "automatisation", "outils"];
export const ISSUES: IssueId[] = ["rien", "acces", "reponse"];
export const PANELS: PanelId[] = ["pages", "fil", "comptes"];

/** La couleur de chaque bloc : elle sert de repère, pas de décoration. */
export type Tone = "vert" | "bleu" | "orange" | "rouge";

export const SECTIONS: { index: 1 | 2 | 3 | 4 | 5; tone: Tone }[] = [
  { index: 1, tone: "vert" },
  { index: 2, tone: "bleu" },
  { index: 3, tone: "vert" },
  { index: 4, tone: "orange" },
  { index: 5, tone: "rouge" },
];

/** Ce que chaque mode ouvre réellement. */
export const MODE_LINK: Record<ModeId, string> = {
  diagnostic: "/diagnostic",
  contenu: "/content",
  sequence: "/sequence",
  automatisation: "/automatisation",
  outils: "/tools",
};

/** Les trois colonnes de dépannage renvoient vers la porte qui existe vraiment. */
export const ISSUE_LINK: Record<IssueId, string> = {
  rien: "/diagnostic",
  acces: "/services#demande",
  reponse: "/perimetre",
};
