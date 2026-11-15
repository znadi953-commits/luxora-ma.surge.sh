/* Agent 1 — le CV : lire, noter, réécrire — sans jamais inventer un chiffre.
 *
 * Un CV « amélioré » par un modèle est un CV qui ment un peu partout : il ajoute « +40 % de
 * conversion » là où le candidat n'a jamais mesuré quoi que ce soit. Ce fichier prend le parti
 * inverse : il **lit** le texte, **compte** ce qui est vérifiable (une adresse, un lien, une plage de
 * dates, une puce chiffrée), **note** sur 100 avec un barème affiché, et **propose** des réécritures
 * dont les trous restent écrits `[to fill]`. Aucune phrase produite ici ne contient un nombre que le
 * candidat n'a pas écrit lui-même.
 *
 * Tout est calculé : pas de modèle, pas de clé, pas de jeton. La même entrée donne toujours la même
 * note — c'est ce qui permet de la comparer avant/après.
 */

export type Critere = {
  id: string;
  label: string;
  points: number;
  max: number;
  ok: boolean;
  pourquoi: string;
};

export type Reecriture = { avant: string; apres: string; pourquoi: string };

export type Cv = {
  texte: string;
  nom: string | null;
  email: string | null;
  telephone: string | null;
  liens: string[];
  sections: string[];
  mots: string[];
  motsCount: number;
  puces: string[];
  pucesChiffrees: number;
  score: number;
  mention: string;
  criteres: Critere[];
  trous: string[];
  reecritures: Reecriture[];
};

const SECTIONS: { id: string; motif: RegExp }[] = [
  { id: "expérience", motif: /\b(exp[ée]riences?|parcours|emplois?|postes?|work experience|experience)\b/i },
  { id: "formation", motif: /\b(formations?|dipl[ôo]mes?|[ée]tudes|education|bac\b|licence|master|ing[ée]nieur)\b/i },
  { id: "compétences", motif: /\b(comp[ée]tences?|skills?|outils|ma[îi]trise|technologies)\b/i },
  { id: "langues", motif: /\b(langues?|languages?|arabe|fran[çc]ais|anglais|darija|amazigh)\b/i },
];

/* Verbes qui ouvrent une puce et disent ce que la personne a fait. Volontairement court : une liste
 * longue laisse passer « responsable de » comme une action, et c'est précisément le mot qui ne dit
 * rien sur un CV. */
const VERBES = /^(pilot[ée]|g[ée]r[ée]|conduit|conçu|con[çc]u|d[ée]ploy[ée]|livr[ée]|r[ée]duit|augment[ée]|cr[ée][ée]|automatis[ée]|migr[ée]|recrut[ée]|form[ée]|vendu|n[ée]goci[ée]|audit[ée]|optimis[ée]|structur[ée]|coordonn[ée]|anim[ée]|d[ée]velopp[ée]|maintenu|suivi|test[ée]|mesur[ée]|document[ée]|traduit|supervis[ée]|budg[ée]t[ée])(?![a-zà-öø-ÿ])/i;

/* Les ouvertures faibles : elles occupent la place d'un verbe sans en être un. La réécriture les
 * remplace par un verbe de la même famille — c'est une transformation de forme, pas un fait ajouté. */
const FAIBLES: { motif: RegExp; remplacement: string }[] = [
  { motif: /^(?:responsable|charg[ée])\s+(?:de|du|des|d')\s*/i, remplacement: "Piloté " },
  { motif: /^(?:en\s+charge\s+de)\s*/i, remplacement: "Piloté " },
  { motif: /^(?:particip[ée]?\s+[àa])\s*/i, remplacement: "Contribué à " },
  { motif: /^(?:mission\s+de)\s*/i, remplacement: "Assuré " },
  { motif: /^(?:mis|mise)\s+en\s+place\s+(?:de|du|des|d')?\s*/i, remplacement: "Déployé " },
  { motif: /^(?:aide|assistance)\s+(?:[àa]|au|aux)\s*/i, remplacement: "Accompagné " },
];

const SENSIBLE = /\b([ée]tat civil|situation familiale|c[ée]libataire|mari[ée]\(?e?\)?|date de naissance|n[ée] le|cin\b|carte nationale|\d{2}\s*ans)\b/i;

const MOTS_VIDES = new Set(
  "avec pour dans des les une est sur que qui pas plus son ses aux par ans the and for with from this that your you our are was des d'un d'une l' la le et en du au il elle on nous vous ils".split(" "),
);

export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[’‘]/g, "'");
}

/** Les mots porteurs d'un texte : trois lettres et plus, sans les mots vides. Sert au recoupement
 *  CV ↔ offre — c'est la seule façon honnête de dire « ton CV ne parle pas de ce que l'offre demande ». */
export function motsDe(texte: string): string[] {
  const vus = new Set<string>();
  for (const brut of normaliser(texte).split(/[^a-z0-9+#.]/)) {
    const mot = brut.replace(/^\.+|\.+$/g, "");
    if (mot.length >= 3 && !/^\d+$/.test(mot) && !MOTS_VIDES.has(mot)) vus.add(mot);
  }
  return [...vus];
}

function lignesUtiles(texte: string): string[] {
  return texte
    .split(/\r?\n/)
    .map((ligne) => ligne.replace(/^[\s•·▪◦*\-–—]+/, "").trim())
    .filter((ligne) => ligne.length > 0);
}

function pucesDe(texte: string): string[] {
  return texte
    .split(/\r?\n/)
    .filter((ligne) => /^\s*(?:[-–—*•·▪◦]|\d+[.)])\s+/.test(ligne))
    .map((ligne) => ligne.replace(/^\s*(?:[-–—*•·▪◦]|\d+[.)])\s+/, "").trim())
    .filter((ligne) => ligne.length > 3);
}

function compteChiffree(puce: string): boolean {
  /* Une plage de dates n'est pas un résultat : « Piloté la relation client (2019 - 2023) » ne dit pas
   * ce que la personne a obtenu. Sans ce nettoyage, la parenthèse de dates suffisait à faire passer la
   * puce pour chiffrée — et la réécriture ne demandait aucun chiffre. Mesuré : deux réécritures sur
   * trois passaient pour mesurées. */
  const sansDates = puce.replace(/\(\s*(?:19|20)\d{2}\s*[-–—à]\s*(?:(?:19|20)\d{2}|présent|present|aujourd'hui)\s*\)/gi, " ");
  /* Un chiffre qui dit un résultat : un pourcentage, un montant, une durée, un volume. Un numéro de
   * téléphone ou une année seule ne compte pas — sinon un CV vide passerait pour mesuré. */
  return /(\d+\s*%|\d[\d\s.,]*\s*(mad|dh|€|\$|eur|k€|k mad)|\d+\s*(jours?|semaines?|mois|heures?|h\b|x\b)|\b\d{2,}\b(?!\s*[-–/]\s*\d)|\+\s*\d|x\s*\d)/i.test(
    sansDates,
  ) && !/^\+?\d[\d\s().-]{7,}$/.test(puce);
}

/* Le téléphone : entre 9 et 15 chiffres, avec ou sans indicatif, par groupes. La première version
 * exigeait un zéro après l'indicatif — donc « +212 6 12 34 56 78 » n'était pas reconnu, et le barème
 * retirait cinq points à un CV qui avait bien un numéro. Un contrôle qui rate la donnée qu'il cherche
 * n'est pas sévère, il est faux. */
function trouverTelephone(texte: string): string | null {
  const candidats = texte.match(/(?:\+?\d[\d\s().-]{7,}\d)/g) ?? [];
  for (const candidat of candidats) {
    const chiffres = candidat.replace(/[^\d]/g, "");
    if (chiffres.length < 9 || chiffres.length > 15) continue;
    /* une date ou une année ne passe pas : « 2019 - 2023 » donne 8 chiffres et deux groupes de 4 */
    if (/^(19|20)\d{2}$/.test(chiffres)) continue;
    if (/^\d{4}\s*[-–—/]\s*\d{4}$/.test(candidat.trim())) continue;
    return candidat.trim();
  }
  return null;
}

export function lireCv(texte: string): Cv {
  const brut = texte.replace(/\r\n/g, "\n");
  const lignes = lignesUtiles(brut);
  const puces = pucesDe(brut);
  const pucesChiffrees = puces.filter(compteChiffree).length;

  const email = brut.match(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/)?.[0] ?? null;
  const telephone = trouverTelephone(brut);
  const liens = [...brut.matchAll(/(?:https?:\/\/|www\.)[^\s)>\]]+|(?:linkedin\.com|github\.com|gitlab\.com|behance\.net)\/[^\s)[\]]+/gi)]
    .map((found) => found[0].replace(/[.,;]$/, ""))
    .slice(0, 6);

  const sections = SECTIONS.filter((section) => section.motif.test(brut)).map((section) => section.id);
  const mots = motsDe(brut);
  const motsCount = brut.split(/\s+/).filter(Boolean).length;

  /* Le nom : la première ligne qui n'est ni une adresse, ni un lien, ni un titre de section, ni un
   * chiffre. On ne le devine pas — s'il n'y en a pas, il reste null et le dossier dira « nom manquant ». */
  const nom =
    lignes.find(
      (ligne) =>
        ligne.length >= 3 &&
        ligne.length <= 60 &&
        !/@|https?:|www\.|\d{4}/.test(ligne) &&
        !SECTIONS.some((section) => section.motif.test(ligne)) &&
        /^[A-ZÀ-Ýa-zà-ÿ' .-]+$/.test(ligne),
    ) ?? null;

  const nombreDeVerbes = puces.filter((puce) => VERBES.test(puce)).length;
  const dates = /\b(19|20)\d{2}\s*(?:[-–—]|à|au|to)\s*(?:(?:19|20)\d{2}|présent|present|aujourd'hui|now)\b/i.test(brut)
    || /\b(19|20)\d{2}\b/.test(brut);
  const sensible = SENSIBLE.test(brut);

  const criteres: Critere[] = [
    { id: "email", label: "Une adresse e-mail", points: email ? 10 : 0, max: 10, ok: Boolean(email), pourquoi: email ? `trouvée : ${email}` : "aucune adresse dans le texte — un recruteur ne peut pas répondre" },
    { id: "telephone", label: "Un téléphone", points: telephone ? 5 : 0, max: 5, ok: Boolean(telephone), pourquoi: telephone ? `trouvé : ${telephone}` : "aucun numéro — à ajouter, jamais à deviner" },
    { id: "lien", label: "Un lien (LinkedIn, GitHub, portfolio)", points: liens.length ? 10 : 0, max: 10, ok: liens.length > 0, pourquoi: liens.length ? `${liens.length} lien(s) : ${liens.join(" · ")}` : "aucun lien : rien à vérifier pour un recruteur pressé" },
    { id: "sections", label: "Les quatre sections attendues", points: sections.length * 5, max: 20, ok: sections.length === 4, pourquoi: `${sections.length}/4 : ${sections.join(", ") || "aucune"}` },
    { id: "chiffres", label: "Des puces qui chiffrent un résultat", points: pucesChiffrees >= 6 ? 20 : pucesChiffrees >= 3 ? 14 : pucesChiffrees >= 1 ? 7 : 0, max: 20, ok: pucesChiffrees >= 3, pourquoi: `${pucesChiffrees} puce(s) chiffrée(s) sur ${puces.length}` },
    { id: "verbes", label: "Des verbes d'action en tête de puce", points: nombreDeVerbes >= 3 ? 10 : nombreDeVerbes >= 1 ? 5 : 0, max: 10, ok: nombreDeVerbes >= 3, pourquoi: `${nombreDeVerbes} puce(s) ouverte(s) par un verbe d'action` },
    { id: "longueur", label: "Une longueur lisible (250 à 900 mots)", points: motsCount >= 250 && motsCount <= 900 ? 10 : 0, max: 10, ok: motsCount >= 250 && motsCount <= 900, pourquoi: `${motsCount} mot(s)` },
    { id: "dates", label: "Des dates", points: dates ? 5 : 0, max: 5, ok: dates, pourquoi: dates ? "au moins une date" : "aucune date : impossible de situer l'expérience" },
    { id: "sensible", label: "Aucune donnée personnelle inutile", points: sensible ? 0 : 10, max: 10, ok: !sensible, pourquoi: sensible ? "âge, situation familiale, CIN ou état civil : à retirer (aucun recruteur n'en a besoin, et c'est un risque)" : "rien de sensible" },
  ];

  const score = criteres.reduce((somme, critere) => somme + critere.points, 0);
  const mention = score >= 80 ? "prêt à envoyer" : score >= 60 ? "trois trous à corriger" : "ne pas envoyer en l'état";

  const trous = criteres.filter((critere) => !critere.ok).map((critere) => `${critere.label} — ${critere.pourquoi}`);

  const reecritures: Reecriture[] = [];
  for (const puce of puces) {
    const faible = FAIBLES.find((regle) => regle.motif.test(puce));
    if (faible) {
      const converti = puce.replace(faible.motif, faible.remplacement);
      reecritures.push({
        avant: puce,
        apres: compteChiffree(converti) ? converti : `${converti} → [to fill] : le chiffre du résultat (%, nombre, délai)`,
        pourquoi: "« responsable de » décrit un poste ; un verbe décrit une action. Le chiffre, lui, vient de toi.",
      });
      continue;
    }
    if (!compteChiffree(puce)) {
      reecritures.push({
        avant: puce,
        apres: `${puce.replace(/[.\s]+$/, "")} → [to fill] : le chiffre du résultat (%, nombre, délai)`,
        pourquoi: "une puce sans chiffre ne se distingue pas d'une intention. Le chiffre exact, tu l'as ; il reste à écrire.",
      });
    }
    if (reecritures.length >= 5) break;
  }

  return {
    texte: brut,
    nom,
    email,
    telephone,
    liens,
    sections,
    mots,
    motsCount,
    puces,
    pucesChiffrees,
    score,
    mention,
    criteres,
    trous,
    reecritures,
  };
}

export type Couverture = { couverts: string[]; manquants: string[]; taux: number };

/** Ce que l'offre demande et que le CV ne dit pas — en mots, sans jugement et sans invention.
 *  Un mot absent du CV n'est pas une compétence manquante : c'est un mot que le CV n'emploie pas. */
export function couverture(cv: Cv, demandes: string[]): Couverture {
  const dedans = new Set(cv.mots);
  const uniques = [...new Set(demandes.map((mot) => normaliser(mot)).filter((mot) => mot.length >= 3))];
  const couverts = uniques.filter((mot) => dedans.has(mot));
  const manquants = uniques.filter((mot) => !dedans.has(mot));
  const taux = uniques.length ? Math.round((couverts.length / uniques.length) * 100) : 0;
  return { couverts, manquants, taux };
}
