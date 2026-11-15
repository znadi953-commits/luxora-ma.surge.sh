/* Agent 2 — les offres : de vraies annonces, avec leur source et leur lien, ou rien.
 *
 * La règle qui gouverne ce fichier : **on ne fabrique pas une offre**. Pas de « 200 offres trouvées »
 * écrit à la main, pas de titre inventé à partir d'un mot-clé. Chaque annonce sort d'une source
 * publique nommée, avec son identifiant, son lien et la date à laquelle la source a répondu. Une
 * source qui ne répond pas est **affichée en panne**, pas retirée en silence — un tableau qui ne
 * montre que les lignes vertes est un tableau qui ment.
 *
 * Et les plateformes qui refusent les robots sont nommées telles quelles, avec le code observé. On ne
 * prétend pas avoir fouillé Emploi.ma, Rekrute ou LinkedIn : ils répondent 403 à un serveur, donc le
 * module les marque « bloqué » et donne la requête à faire à la main.
 */

export type SourceId = "arbeitnow" | "remotive" | "jobicy" | "himalayas" | "remoteok" | "weworkremotely";

export type Offre = {
  id: string;
  titre: string;
  societe: string;
  lieu: string;
  source: SourceId;
  url: string;
  publie: string | null;
  /** le texte de l'annonce, nettoyé — sert à trouver un e-mail et à recouper les mots du CV */
  description: string;
  email: string | null;
  motsCles: string[];
  /** le lien a-t-il répondu pendant cette recherche ? true / false / null = on n'a pas pu savoir */
  urlVivante: boolean | null;
  score: number;
};

export type EtatSource = { id: SourceId; nom: string; ok: boolean; ms: number; offres: number; note: string };

export type SourceBloquee = { nom: string; adresse: string; code: string; mesure: string; requete: string };

export type Recherche = {
  q: string;
  le: string;
  ms: number;
  offres: Offre[];
  sources: EtatSource[];
  bloquees: SourceBloquee[];
  refus: string[];
  lues: number;
  ecartees: number;
};

export const NOMS: Record<SourceId, string> = {
  arbeitnow: "Arbeitnow",
  remotive: "Remotive",
  jobicy: "Jobicy",
  himalayas: "Himalayas",
  remoteok: "Remote OK",
  weworkremotely: "We Work Remotely",
};

/** Le nom lisible d'une source — « sur Remote OK », pas « sur remoteok ». */
export function nomSource(id: string): string {
  return (NOMS as Record<string, string | undefined>)[id] ?? id;
}

/* Mesuré le 2026-11-03 depuis un serveur, sans navigateur. Ce n'est pas une opinion sur ces sites :
 * c'est le code qu'ils renvoient à un inconnu qui demande la page. */
export const BLOQUEES: SourceBloquee[] = [
  {
    nom: "Emploi.ma",
    adresse: "emploi.ma",
    code: "403",
    mesure: "Cloudflare « Just a moment… » — mesuré le 2026-11-03 sur /rss.xml et /offres-emploi-maroc",
    requete: "https://www.emploi.ma/recherche-jobs-maroc",
  },
  {
    nom: "Rekrute",
    adresse: "rekrute.com",
    code: "403",
    mesure: "« Access denied. » (14 octets) — mesuré le 2026-11-03 sur /offres.html",
    requete: "https://www.rekrute.com/offres.html",
  },
  {
    nom: "LinkedIn",
    adresse: "linkedin.com",
    code: "—",
    mesure: "aucune API publique d'offres sans compte : non appelé, donc non prétendu",
    requete: "https://www.linkedin.com/jobs/search/?keywords=",
  },
];

/* Un en-tête HTTP est du latin-1 : le tiret cadratin de la première version faisait planter fetch
 * avant même la requête (« Cannot convert argument to a ByteString »). Le nom du module reste dans
 * l'en-tête, en ASCII. */
const UA = "Zin studio - /travail (lecture d'offres publiques)";
const TAILLE_MAX = 220_000; // 220 000 caractères par annonce : au-delà, ce n'est plus une annonce
const DELAI = 15_000;

function nettoyer(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TAILLE_MAX);
}

function emailDe(texte: string): string | null {
  const trouve = texte.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i)?.[0] ?? null;
  /* Les adresses de plateforme ne sont pas des adresses de recrutement : répondre à
   * noreply@… ne postule nulle part. On les écarte pour ne pas promettre un envoi qui n'arrive pas. */
  if (!trouve || /(noreply|no-reply|donotreply|example\.|sentry|wixpress)/i.test(trouve)) return null;
  return trouve;
}

function date(iso: string | number | null | undefined): string | null {
  if (iso === null || iso === undefined || iso === "") return null;
  const nombre = typeof iso === "number" ? iso : Number(iso);
  const valeur = Number.isFinite(nombre) && String(iso).length <= 10 ? nombre * 1000 : Date.parse(String(iso));
  if (!Number.isFinite(valeur)) return null;
  return new Date(valeur).toISOString().slice(0, 10);
}

function mots(texte: string): string[] {
  const vus = new Set<string>();
  for (const brut of texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9+#.]/)) {
    const mot = brut.replace(/^\.+|\.+$/g, "");
    if (mot.length >= 3 && !/^\d+$/.test(mot)) vus.add(mot);
  }
  return [...vus].slice(0, 400);
}

async function lireJson(url: string): Promise<unknown> {
  const reponse = await fetch(url, {
    signal: AbortSignal.timeout(DELAI),
    headers: { "user-agent": UA, accept: "application/json" },
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
  return reponse.json();
}

type Brut = Record<string, unknown>;
const texte = (valeur: unknown): string => (typeof valeur === "string" ? valeur : typeof valeur === "number" ? String(valeur) : "");
const liste = (valeur: unknown): string => (Array.isArray(valeur) ? valeur.map((item) => texte(item)).join(", ") : texte(valeur));

/* Chaque source rend des Offre sans `score` ni `urlVivante` : le tri et la vérification se font une
 * seule fois, après, pour toutes les sources à la fois. */
type Partiel = Omit<Offre, "score" | "urlVivante">;

const SOURCES: { id: SourceId; appeler: (q: string) => Promise<Partiel[]> }[] = [
  {
    id: "arbeitnow",
    appeler: async () => {
      const brut = (await lireJson("https://www.arbeitnow.com/api/job-board-api")) as { data?: Brut[] };
      return (brut.data ?? []).flatMap((ligne) => {
        const titre = texte(ligne.title);
        const url = texte(ligne.url);
        if (!titre || !url) return [];
        return [
          {
            id: `arbeitnow-${texte(ligne.slug) || url}`,
            titre,
            societe: texte(ligne.company_name),
            lieu: texte(ligne.location) || "—",
            source: "arbeitnow" as const,
            url,
            publie: date(texte(ligne.created_at)),
            description: nettoyer(texte(ligne.description)),
            email: emailDe(nettoyer(texte(ligne.description))),
            motsCles: mots(`${titre} ${liste(ligne.tags)} ${texte(ligne.job_types)}`),
          },
        ];
      });
    },
  },
  {
    id: "remotive",
    appeler: async (q) => {
      const url = new URL("https://remotive.com/api/remote-jobs");
      url.searchParams.set("limit", "60");
      if (q) url.searchParams.set("search", q);
      const brut = (await lireJson(url.toString())) as { jobs?: Brut[] };
      return (brut.jobs ?? []).flatMap((ligne) => {
        const titre = texte(ligne.title);
        const lien = texte(ligne.url);
        if (!titre || !lien) return [];
        return [
          {
            id: `remotive-${texte(ligne.id) || lien}`,
            titre,
            societe: texte(ligne.company_name),
            lieu: texte(ligne.candidate_required_location) || "—",
            source: "remotive" as const,
            url: lien,
            publie: date(texte(ligne.publication_date)),
            description: nettoyer(texte(ligne.description)),
            email: emailDe(nettoyer(texte(ligne.description))),
            motsCles: mots(`${titre} ${liste(ligne.tags)} ${texte(ligne.category)}`),
          },
        ];
      });
    },
  },
  {
    id: "jobicy",
    appeler: async (q) => {
      const url = new URL("https://jobicy.com/api/v2/remote-jobs");
      url.searchParams.set("count", "50");
      /* Jobicy attend UN tag (« react »), pas une phrase : mesuré le 2026-11-03, « developpeur react »
       * rend zéro annonce et « react » en rend dix. Prendre le premier mot est une devinette, mais une
       * devinette affichée : si la source rend zéro, la ligne le dit. */
      const tag = q.split(/\s+/).filter(Boolean).pop();
      if (tag) url.searchParams.set("tag", tag);
      const brut = (await lireJson(url.toString())) as { jobs?: Brut[] };
      return (brut.jobs ?? []).flatMap((ligne) => {
        const titre = texte(ligne.jobTitle);
        const lien = texte(ligne.url);
        if (!titre || !lien) return [];
        const description = nettoyer(texte(ligne.jobDescription));
        return [
          {
            id: `jobicy-${texte(ligne.id) || lien}`,
            titre,
            societe: texte(ligne.companyName),
            lieu: texte(ligne.jobGeo) || "—",
            source: "jobicy" as const,
            url: lien,
            publie: date(texte(ligne.pubDate)),
            description,
            email: emailDe(description),
            motsCles: mots(`${titre} ${liste(ligne.jobIndustry)} ${liste(ligne.jobType)}`),
          },
        ];
      });
    },
  },
  {
    id: "himalayas",
    appeler: async () => {
      const brut = (await lireJson("https://himalayas.app/jobs/api?limit=50")) as { jobs?: Brut[] };
      return (brut.jobs ?? []).flatMap((ligne) => {
        const titre = texte(ligne.title);
        const lien = texte(ligne.applicationLink) || texte(ligne.guid);
        if (!titre || !lien) return [];
        const description = nettoyer(texte(ligne.description));
        return [
          {
            id: `himalayas-${texte(ligne.guid) || lien}`,
            titre,
            societe: texte(ligne.companyName),
            lieu: liste(ligne.locationRestrictions) || "—",
            source: "himalayas" as const,
            url: lien,
            publie: date(texte(ligne.pubDate)),
            description,
            email: emailDe(description),
            motsCles: mots(`${titre} ${liste(ligne.categories)} ${liste(ligne.seniority)}`),
          },
        ];
      });
    },
  },
  {
    id: "remoteok",
    appeler: async () => {
      const brut = (await lireJson("https://remoteok.com/api")) as Brut[];
      return (Array.isArray(brut) ? brut : []).flatMap((ligne) => {
        const titre = texte(ligne.position);
        const lien = texte(ligne.url) || texte(ligne.apply_url);
        if (!titre || !lien || !/^https?:/i.test(lien)) return [];
        const description = nettoyer(texte(ligne.description));
        return [
          {
            id: `remoteok-${texte(ligne.id) || lien}`,
            titre,
            societe: texte(ligne.company),
            lieu: texte(ligne.location) || "—",
            source: "remoteok" as const,
            url: lien,
            publie: date(texte(ligne.date)),
            description,
            email: emailDe(description) ?? emailDe(texte(ligne.apply_url)),
            motsCles: mots(`${titre} ${liste(ligne.tags)}`),
          },
        ];
      });
    },
  },
  {
    id: "weworkremotely",
    appeler: async () => {
      const reponse = await fetch("https://weworkremotely.com/categories/remote-programming-jobs.rss", {
        signal: AbortSignal.timeout(DELAI),
        headers: { "user-agent": UA },
        cache: "no-store",
      });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
      const xml = await reponse.text();
      const items = xml.split(/<item>/).slice(1);
      return items.flatMap((bloc) => {
        const titreBrut = bloc.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? "";
        const lien = bloc.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? "";
        const region = bloc.match(/<region>([\s\S]*?)<\/region>/)?.[1]?.trim() ?? "";
        const corps = nettoyer(bloc.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? "");
        const [societe, ...reste] = titreBrut.split(":");
        const titre = reste.join(":").trim() || titreBrut;
        if (!titre || !/^https?:/i.test(lien)) return [];
        return [
          {
            id: `wwr-${lien}`,
            titre,
            societe: (reste.length ? societe : "").trim() || "—",
            lieu: region || "—",
            source: "weworkremotely" as const,
            url: lien,
            publie: date(bloc.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim()),
            description: corps,
            email: emailDe(corps),
            motsCles: mots(`${titre} ${bloc.match(/<category>([\s\S]*?)<\/category>/)?.[1] ?? ""}`),
          },
        ];
      });
    },
  },
];

function scoreDe(offre: Partiel, demandes: string[]): number {
  if (!demandes.length) return 1;
  const titre = ` ${offre.titre.toLowerCase()} `;
  const cles = ` ${offre.motsCles.join(" ")} `;
  const corps = ` ${offre.description.toLowerCase().slice(0, 4_000)} `;
  let score = 0;
  for (const mot of demandes) {
    if (titre.includes(mot)) score += 3;
    else if (cles.includes(mot)) score += 2;
    else if (corps.includes(mot)) score += 1;
  }
  return score;
}

/** Le lien répond-il ? Trois états, et « inconnu » est un état : un 403 sur un HEAD ne veut pas dire
 *  que l'annonce est morte, et on ne transforme pas une ignorance en verdict. */
async function vivante(url: string): Promise<boolean | null> {
  for (const methode of ["HEAD", "GET"] as const) {
    try {
      const reponse = await fetch(url, {
        method: methode,
        redirect: "follow",
        signal: AbortSignal.timeout(7_000),
        headers: { "user-agent": "Mozilla/5.0 (compatible; Zin studio)" },
        cache: "no-store",
      });
      if (reponse.status < 400) return true;
      if (reponse.status === 403 || reponse.status === 405 || reponse.status === 429) continue;
      if (methode === "GET") return false;
    } catch {
      if (methode === "GET") return false;
    }
  }
  return null;
}

export async function chercherOffres(q: string, max = 6): Promise<Recherche> {
  const debut = Date.now();
  const demande = q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const demandes = demande
    .split(/[^a-z0-9+#.]+/)
    .filter((mot) => mot.length >= 3)
    .slice(0, 8);

  const etats: EtatSource[] = [];
  const refus: string[] = [];
  const brutes: Partiel[] = [];

  const resultats = await Promise.all(
    SOURCES.map(async (source) => {
      const t0 = Date.now();
      try {
        const offres = await source.appeler(demande.replace(/[^a-z0-9 ]/g, "").trim().slice(0, 40));
        return { id: source.id, offres, ms: Date.now() - t0, erreur: null as string | null };
      } catch (error) {
        return { id: source.id, offres: [] as Partiel[], ms: Date.now() - t0, erreur: error instanceof Error ? error.message : "erreur inconnue" };
      }
    }),
  );

  for (const resultat of resultats) {
    etats.push({
      id: resultat.id,
      nom: NOMS[resultat.id],
      ok: resultat.erreur === null,
      ms: resultat.ms,
      offres: resultat.offres.length,
      note: resultat.erreur === null ? `${resultat.offres.length} annonce(s) lue(s)` : `en panne : ${resultat.erreur}`,
    });
    if (resultat.erreur) refus.push(`${NOMS[resultat.id]} n'a pas répondu (${resultat.erreur}) — la source est affichée en panne, pas retirée.`);
    brutes.push(...resultat.offres);
  }

  const vues = new Set<string>();
  const uniques: Partiel[] = [];
  let ecartees = 0;
  for (const offre of brutes) {
    const cle = `${offre.titre}|${offre.societe}`.toLowerCase().replace(/\s+/g, " ").slice(0, 120);
    if (vues.has(cle)) {
      ecartees += 1;
      continue;
    }
    if (!/^https?:\/\//i.test(offre.url)) {
      ecartees += 1;
      continue;
    }
    vues.add(cle);
    uniques.push(offre);
  }

  const notees = uniques
    .map((offre) => ({ ...offre, score: scoreDe(offre, demandes), urlVivante: null as boolean | null }))
    .filter((offre) => (demandes.length ? offre.score > 0 : true))
    .sort((a, b) => b.score - a.score || (b.publie ?? "").localeCompare(a.publie ?? ""));

  const retenues = notees.slice(0, Math.max(1, Math.min(max, 12)));
  const verifications = await Promise.all(retenues.map((offre) => vivante(offre.url)));
  retenues.forEach((offre, index) => {
    offre.urlVivante = verifications[index];
  });

  if (!retenues.length) {
    refus.push(
      demandes.length
        ? `Aucune des ${uniques.length} annonces lues ce jour ne contient « ${q.trim()} ». Ce n'est pas « zéro offre » : c'est « zéro sur les six sources publiques interrogées à cette heure » — et ces six sources sont surtout techniques et à distance. Pour un métier de bureau ou de commerce, les tableaux marocains sont plus justes : ils refusent un serveur (403), donc la recherche se fait à la main, avec les trois liens ci-dessus.`
        : "Aucune annonce retenue : précise un métier.",
    );
  }

  return {
    q: q.trim(),
    le: new Date().toISOString(),
    ms: Date.now() - debut,
    offres: retenues,
    sources: etats,
    bloquees: BLOQUEES,
    refus,
    lues: brutes.length,
    ecartees,
  };
}
