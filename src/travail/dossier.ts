/* Agent 3 — le dossier : il prépare l'envoi, il n'envoie pas.
 *
 * C'est la seule ligne de ce projet où il aurait été facile de mentir. « Agent qui postule tout seul »
 * est une promesse qu'aucune API publique ne tient : LinkedIn n'ouvre pas de porte, les ATS demandent
 * un compte, et un robot qui remplit vingt formulaires en une nuit fait blacklister le candidat — pas
 * le recruter. Donc ce module rend un **dossier prêt à envoyer** : l'adresse (trouvée dans l'annonce,
 * jamais devinée), l'objet, la lettre, la pièce jointe à joindre, et la liste de ce qui manque.
 * Le statut possible est un seul mot : « à envoyer ». `envoyer` n'existe pas ici, et l'audit vérifie
 * qu'aucun `fetch` de ce fichier ne sort vers un service de courrier.
 *
 * Aucun chiffre n'est écrit : ni années d'expérience, ni prétention salariale, ni disponibilité. Les
 * trous restent `[to fill]` — c'est le candidat qui les remplit, parce que c'est lui qui les connaît.
 */

import { createHash } from "node:crypto";

import { couverture, type Cv } from "./cv";
import { nomSource, type Offre } from "./offres";

export type Canal = "email" | "formulaire" | "inconnu";

export type Dossier = {
  offre: { titre: string; societe: string; url: string; source: string };
  canal: Canal;
  dest: string;
  objet: string;
  lettre: string;
  couverture: { couverts: string[]; manquants: string[]; taux: number };
  checklist: { quoi: string; ok: boolean; detail: string }[];
  bloqueurs: string[];
  /** le seul statut que ce module sait produire */
  statut: "à envoyer";
  empreinte: string;
  /** ce qui n'a pas été écrit, et pourquoi — affiché tel quel dans la page */
  refus: string[];
};

const SALUTATIONS = /^(madame|monsieur|bonjour|hello|dear)/i;

function propre(valeur: string): string {
  return valeur.replace(/\s+/g, " ").trim();
}

/** La lettre : quatre paragraphes, dont deux que le candidat doit remplir lui-même.
 *  Les mots de l'offre présents dans le CV sont cités — ce sont des faits, pas des qualités. */
function ecrireLettre(cv: Cv, offre: Offre, couverts: string[], manquants: string[]): string {
  const nom = cv.nom ?? "[to fill : ton prénom et ton nom]";
  const societe = offre.societe && offre.societe !== "—" ? offre.societe : "[to fill : le nom de l'entreprise]";
  const atouts = couverts.slice(0, 4);
  const lacunes = manquants.slice(0, 3);

  const lignes = [
    "Madame, Monsieur,",
    "",
    `Je postule au poste de ${propre(offre.titre)} chez ${societe}. Votre annonce est en ligne sur ${nomSource(offre.source)} ; je l'ai lue en entier, y compris la partie sur les conditions.`,
    "",
    atouts.length
      ? `Ce que je peux apporter, dans les mots de votre annonce : ${atouts.join(", ")}. Mon CV détaille où et quand je l'ai fait — pas seulement que je sais le faire.`
      : "Mon CV détaille les postes que j'ai occupés et ce que j'y ai produit. [to fill : une ligne qui relie ton expérience la plus proche à ce poste]",
    "",
    lacunes.length
      ? `Deux points sur lesquels je préfère être clair tout de suite : ${lacunes.join(", ")} ne figurent pas dans mon CV. Soit je les pratique sans les avoir écrits, soit je ne les pratique pas — je le dirai en entretien plutôt que de le laisser croire ici.`
      : "Je n'ai rien vu dans votre annonce que mon CV ne couvre pas ; si un point vous manque, dites-le-moi et je réponds précisément.",
    "",
    `Je suis disponible pour un échange à votre convenance. [to fill : la date à partir de laquelle tu es disponible]`,
    "",
    "Bien à vous,",
    nom,
    cv.telephone ?? "[to fill : ton téléphone]",
    cv.email ?? "[to fill : ton adresse e-mail]",
  ];
  return lignes.join("\n");
}

function blocageSi(paires: { quoi: string; ok: boolean; detail: string; bloque?: boolean }[]): string[] {
  return paires.filter((pair) => !pair.ok && pair.bloque).map((pair) => pair.detail);
}

export function preparerDossier(cv: Cv, offre: Offre): Dossier {
  const emailOffre = offre.email;
  const canal: Canal = emailOffre ? "email" : offre.url ? "formulaire" : "inconnu";
  const dest = emailOffre ?? offre.url ?? "";

  /* Les mots que l'offre demande : son titre et ses mots-clés, rien de plus. Une liste de compétences
   * déduite d'un texte libre serait une invention déguisée en analyse. */
  const demandes = [...new Set([...offre.motsCles, ...propre(offre.titre).toLowerCase().split(/[^a-zà-ÿ+#.]+/)])].filter((mot) => mot.length >= 3);
  const couv = couverture(cv, demandes.slice(0, 40));

  const nom = cv.nom;
  const objet = `Candidature — ${propre(offre.titre)}${nom ? ` — ${nom}` : ""}`;
  const lettre = ecrireLettre(cv, offre, couv.couverts, couv.manquants);

  const checklist = [
    { quoi: "Une adresse d'envoi réelle", ok: canal !== "inconnu", detail: canal === "email" ? `e-mail trouvé dans l'annonce : ${dest}` : canal === "formulaire" ? "l'annonce renvoie vers un formulaire — le lien est ci-dessus" : "l'annonce ne dit pas où postuler : on ne devine pas une adresse", bloque: true },
    { quoi: "Le nom du candidat", ok: Boolean(nom), detail: nom ? `lu dans le CV : ${nom}` : "le CV ne commence pas par un nom lisible — le dossier restera « [to fill] »", bloque: true },
    { quoi: "L'adresse e-mail du candidat", ok: Boolean(cv.email), detail: cv.email ?? "aucune adresse dans le CV : un recruteur ne peut pas répondre", bloque: true },
    { quoi: "Un téléphone joignable", ok: Boolean(cv.telephone), detail: cv.telephone ?? "aucun numéro dans le CV", bloque: false },
    { quoi: "Un CV qui tient debout", ok: cv.score >= 60, detail: `note du CV : ${cv.score}/100 — ${cv.mention}`, bloque: cv.score < 60 },
    { quoi: "Le lien de l'annonce vérifié", ok: offre.urlVivante !== false, detail: offre.urlVivante === true ? "le lien a répondu pendant la recherche" : offre.urlVivante === null ? "réponse inconnue (403 ou délai) — à ouvrir à la main avant d'envoyer" : "le lien ne répond plus : l'annonce est peut-être retirée", bloque: offre.urlVivante === false },
  ];

  const bloqueurs = blocageSi(checklist);
  if (cv.score < 60) bloqueurs.push(`Le CV est noté ${cv.score}/100 (${cv.mention}) : envoie d'abord l'étape 1, sinon la lettre parle d'un CV que le recruteur ne lira pas.`);

  const empreinte = createHash("sha256").update(`${cv.texte}\u0000${offre.id}\u0000${offre.url}`).digest("hex").slice(0, 16);

  const refus = [
    "Ce dossier n'est envoyé par personne : le studio prépare, tu cliques. Un compte de recrutement qui reçoit vingt candidatures automatisées en une nuit ne classe pas le candidat, il le signale.",
    "Aucune expérience, aucun diplôme, aucun chiffre n'a été ajouté au CV. Ce qui manquait reste « [to fill] ».",
    canal === "inconnu"
      ? "L'annonce ne contient ni adresse ni formulaire : le module refuse d'en fabriquer une."
      : `Le canal est ${canal === "email" ? "l'e-mail trouvé dans le texte de l'annonce" : "le lien de postulation de l'annonce"} — pas une adresse déduite du nom de l'entreprise.`,
  ];

  if (SALUTATIONS.test(offre.titre)) refus.push("Le titre de l'annonce ressemble à une salutation : vérifie qu'il s'agit bien d'un poste avant de l'envoyer.");

  return {
    offre: { titre: propre(offre.titre), societe: offre.societe, url: offre.url, source: nomSource(offre.source) },
    canal,
    dest,
    objet,
    lettre,
    couverture: couv,
    checklist,
    bloqueurs,
    statut: "à envoyer",
    empreinte,
    refus,
  };
}
