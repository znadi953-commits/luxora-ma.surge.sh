/* Étape 4 — le suivi : ce qui est parti, ce qui a répondu, ce qu'il faut relancer.
 *
 * C'est l'étape où il aurait été le plus facile d'inventer : « taux de réponse 34 % » a l'air d'un
 * résultat et n'est souvent qu'une moyenne posée là pour faire sérieux. Ici, tout est **compté sur les
 * lignes que le candidat a saisies**, et une date de relance est une **soustraction de dates**, jamais
 * une estimation. S'il n'y a pas de date d'envoi, il n'y a pas de relance — et la ligne le dit.
 *
 * Le stockage n'est pas ici : les lignes vivent dans le navigateur du candidat (localStorage), et le
 * serveur ne fait que **calculer** ce tableau. Aucune candidature n'est écrite en base, aucune ne part
 * par courrier. Un suivi de candidatures est une donnée personnelle : elle reste chez la personne.
 */

export const STATUTS = ["a_envoyer", "envoyee", "repondue", "entretien", "refus"] as const;
export type Statut = (typeof STATUTS)[number];

export const STATUT_LABEL: Record<Statut, string> = {
  a_envoyer: "à envoyer",
  envoyee: "envoyée",
  repondue: "réponse reçue",
  entretien: "entretien",
  refus: "refus",
};

/** Une ligne de suivi. `date` est une date d'envoi **au format AAAA-MM-JJ**, écrite par le candidat. */
export type Ligne = {
  id: string;
  poste: string;
  entreprise: string;
  url: string;
  statut: Statut;
  date: string | null;
  note: string;
  empreinte: string;
};

export type LigneLue = Ligne & {
  /** jours depuis l'envoi — `null` quand il n'y a pas de date, jamais deviné */
  jours: number | null;
  /** relance due : envoyée, sans réponse, et au moins DELAI_RELANCE jours après l'envoi */
  relance: boolean;
  prochaine: string;
};

export type Tableau = {
  aujourdhui: string;
  delaiRelance: number;
  lignes: LigneLue[];
  compte: Record<Statut, number>;
  total: number;
  envoyees: number;
  reponses: number;
  tauxReponse: number | null;
  relancesDues: number;
  sansDate: number;
  refus: string[];
};

export const DELAI_RELANCE = 7;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function estDate(valeur: string): boolean {
  if (!DATE.test(valeur)) return false;
  const temps = Date.parse(`${valeur}T00:00:00Z`);
  return Number.isFinite(temps) && new Date(temps).toISOString().slice(0, 10) === valeur;
}

function joursEntre(depuis: string, jusqua: string): number {
  const a = Date.parse(`${depuis}T00:00:00Z`);
  const b = Date.parse(`${jusqua}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function prochaineDe(statut: Statut, jours: number | null): string {
  if (statut === "a_envoyer") return "envoyer quand le CV est prêt";
  if (statut === "refus") return "rien — la ligne reste pour mémoire";
  if (statut === "entretien") return "préparer l'entretien (l'annonce est à relire)";
  if (statut === "repondue") return "répondre dans la journée";
  if (jours === null) return "date d'envoi manquante : sans elle, aucune relance n'est calculable";
  const reste = DELAI_RELANCE - jours;
  if (reste > 0) return `relancer dans ${reste} jour(s)`;
  return `relancer maintenant (envoyée il y a ${jours} jours)`;
}

/** Valide et normalise une ligne venue du navigateur. Une ligne invalide est **rejetée avec sa raison**,
 *  pas réparée en silence : un statut inventé produirait des compteurs faux. */
export function lireLigne(brut: unknown, index: number, refus: string[]): Ligne | null {
  if (!brut || typeof brut !== "object") {
    refus.push(`ligne ${index + 1} : ce n'est pas un objet`);
    return null;
  }
  const data = brut as Record<string, unknown>;
  const poste = typeof data.poste === "string" ? data.poste.trim().slice(0, 160) : "";
  if (!poste) {
    refus.push(`ligne ${index + 1} : sans intitulé de poste, elle ne veut rien dire`);
    return null;
  }
  const statut = typeof data.statut === "string" ? (data.statut as Statut) : "a_envoyer";
  if (!STATUTS.includes(statut)) {
    refus.push(`ligne ${index + 1} : statut « ${String(data.statut)} » inconnu — cinq statuts existent : ${STATUTS.join(", ")}`);
    return null;
  }
  const dateBrute = typeof data.date === "string" ? data.date.trim() : "";
  let date: string | null = null;
  if (dateBrute) {
    if (!estDate(dateBrute)) {
      refus.push(`ligne ${index + 1} : date « ${dateBrute} » refusée — il faut AAAA-MM-JJ, et une date qui existe`);
      return null;
    }
    date = dateBrute;
  }
  if (date && statut === "a_envoyer") {
    refus.push(`ligne ${index + 1} : « à envoyer » avec une date d'envoi — incohérent, on ne compte pas une candidature partie et non partie`);
    return null;
  }
  const url = typeof data.url === "string" && /^https?:\/\//i.test(data.url) ? data.url.slice(0, 400) : "";
  return {
    id: typeof data.id === "string" && data.id ? data.id.slice(0, 60) : `ligne-${index + 1}`,
    poste,
    entreprise: typeof data.entreprise === "string" ? data.entreprise.trim().slice(0, 120) : "",
    url,
    statut,
    date,
    note: typeof data.note === "string" ? data.note.trim().slice(0, 400) : "",
    empreinte: typeof data.empreinte === "string" ? data.empreinte.slice(0, 32) : "",
  };
}

export function tableau(lignes: unknown[], aujourdhui = new Date().toISOString().slice(0, 10)): Tableau {
  const refus: string[] = [];
  if (lignes.length > 200) refus.push(`${lignes.length} lignes reçues : le maximum est 200. Au-delà, ce n'est plus un suivi, c'est un envoi en masse.`);
  const lues = lignes
    .slice(0, 200)
    .map((brut, index) => lireLigne(brut, index, refus))
    .filter((ligne): ligne is Ligne => ligne !== null);

  const compte: Record<Statut, number> = { a_envoyer: 0, envoyee: 0, repondue: 0, entretien: 0, refus: 0 };
  let sansDate = 0;
  const sortie: LigneLue[] = lues.map((ligne) => {
    const jours = ligne.date ? joursEntre(ligne.date, aujourdhui) : null;
    /* une date dans le futur est une saisie fausse : elle ne devient pas « il y a -3 jours » */
    const joursReels = jours !== null && jours >= 0 ? jours : null;
    const relance = ligne.statut === "envoyee" && joursReels !== null && joursReels >= DELAI_RELANCE;
    if (ligne.statut !== "a_envoyer" && !ligne.date) sansDate += 1;
    compte[ligne.statut] += 1;
    return { ...ligne, jours: joursReels, relance, prochaine: prochaineDe(ligne.statut, joursReels) };
  });

  /* L'ordre est celui de l'action : à relancer d'abord, puis les dates les plus anciennes. Une liste
   * triée par date d'ajout met en haut la candidature la plus récente — c'est-à-dire la moins urgente. */
  sortie.sort((a, b) => {
    if (a.relance !== b.relance) return a.relance ? -1 : 1;
    const rang = (ligne: LigneLue): number =>
      ligne.statut === "a_envoyer" ? 1 : ligne.statut === "repondue" || ligne.statut === "entretien" ? 2 : ligne.statut === "envoyee" ? 3 : 4;
    if (rang(a) !== rang(b)) return rang(a) - rang(b);
    return (a.date ?? "").localeCompare(b.date ?? "");
  });

  const envoyees = compte.envoyee + compte.repondue + compte.entretien + compte.refus;
  const reponses = compte.repondue + compte.entretien + compte.refus;

  if (!lues.length && !refus.length) refus.push("Le suivi est vide : ajoute une candidature depuis l'étape 3, ou colle deux lignes à la main.");

  return {
    aujourdhui,
    delaiRelance: DELAI_RELANCE,
    lignes: sortie,
    compte,
    total: lues.length,
    envoyees,
    reponses,
    /* Pas de taux quand rien n'est parti : 0 % laisserait croire qu'on a envoyé et qu'on a été ignoré. */
    tauxReponse: envoyees > 0 ? Math.round((reponses / envoyees) * 100) : null,
    relancesDues: sortie.filter((ligne) => ligne.relance).length,
    sansDate,
    refus,
  };
}

/** L'export : un CSV que le candidat peut ouvrir dans Excel, avec les colonnes qui servent vraiment.
 *  Le point-virgule, parce qu'Excel en français lit la virgule comme un séparateur décimal. */
export function versCsv(lignes: Ligne[]): string {
  const entete = "poste;entreprise;statut;date_envoi;jours_depuis_envoi;relance_due;note;url";
  const corps = lignes.map((ligne) => {
    const jours = ligne.date ? joursEntre(ligne.date, new Date().toISOString().slice(0, 10)) : null;
    const relance = ligne.statut === "envoyee" && jours !== null && jours >= DELAI_RELANCE ? "oui" : "non";
    const propre = (valeur: string): string => `"${valeur.replace(/"/g, '""')}"`;
    return [
      propre(ligne.poste),
      propre(ligne.entreprise),
      propre(STATUT_LABEL[ligne.statut]),
      ligne.date ?? "",
      jours === null ? "" : String(jours),
      relance,
      propre(ligne.note),
      propre(ligne.url),
    ].join(";");
  });
  return [entete, ...corps].join("\n");
}
