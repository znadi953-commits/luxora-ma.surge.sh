import { NextResponse } from "next/server";

import { lireCv } from "@/travail/cv";
import { preparerDossier } from "@/travail/dossier";
import { chercherOffres, type Offre } from "@/travail/offres";
import { STATUTS, tableau, versCsv } from "@/travail/suivi";

/* /api/travail — quatre étapes, quatre fonctions nommées, aucune ne débite rien.
 *
 *   { etape: "cv",      cv: "<le texte du CV>" }
 *   { etape: "offres",  q: "développeur react", max?: 6 }
 *   { etape: "dossier", cv: "<le texte du CV>", offre: { …une offre de l'étape 2… } }
 *   { etape: "suivi",   lignes: [ …les candidatures, telles que le navigateur les garde… ] }
 *
 * Chaque réponse dit quelle fonction a tourné (`fonction`), parce que « l'agent a répondu » n'est pas
 * une information : le nom de la fonction, lui, se vérifie. Aucune réponse ne contient un chiffre qui
 * ne soit calculé ici ou lu dans une annonce publique.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ETAPES = ["cv", "offres", "dossier", "suivi"] as const;
type Etape = (typeof ETAPES)[number];

const SEEN = new Map<string, number[]>();
const PER_HOUR = 60;
const WINDOW = 60 * 60 * 1000;

function allowed(ip: string): boolean {
  const now = Date.now();
  const mine = (SEEN.get(ip) ?? []).filter((at) => now - at < WINDOW);
  if (mine.length >= PER_HOUR) return false;
  mine.push(now);
  SEEN.set(ip, mine);
  if (SEEN.size > 4_000) for (const [key, times] of SEEN) if (!times.some((at) => now - at < WINDOW)) SEEN.delete(key);
  return true;
}

function adresse(request: Request): string {
  const entete = request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? "local";
  return entete.split(",")[0].trim() || "local";
}

const CV_MAX = 20_000;

function refuser(message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: message, etapes: ETAPES }, { status });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    ok: true,
    etapes: [
      {
        id: "cv",
        fonction: "lireCv",
        entree: "{ cv }",
        rend: "note /100, 9 critères, trous, réécritures avec « [to fill] »",
        neFaitPas: "n'ajoute aucune expérience, aucun diplôme, aucun chiffre",
      },
      {
        id: "offres",
        fonction: "chercherOffres",
        entree: "{ q, max? }",
        rend: "de vraies annonces avec source, lien et état du lien — et les sources en panne, nommées",
        neFaitPas: "ne fouille pas Emploi.ma, Rekrute ni LinkedIn (403 ou pas d'API) et ne fabrique aucune annonce",
      },
      {
        id: "dossier",
        fonction: "preparerDossier",
        entree: "{ cv, offre }",
        rend: "canal, objet, lettre, pièces à joindre, bloqueurs — statut « à envoyer »",
        neFaitPas: "n'envoie rien : aucun `fetch` sortant, aucun compte utilisé",
      },
      {
        id: "suivi",
        fonction: "tableau",
        entree: "{ lignes: [{ poste, entreprise, url, statut, date, note }] }",
        rend: "comptes, taux de réponse calculé, relances dues (envoi + 7 jours), prochaine action par ligne",
        neFaitPas: "ne stocke rien : les lignes restent dans ton navigateur, aucune candidature n'est écrite en base ni envoyée",
      },
    ],
    cout: "0 jeton — aucun modèle appelé",
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!allowed(adresse(request))) return refuser("Soixante appels par heure et par adresse. Réessayez dans un moment.", 429);

  let corps: unknown = null;
  try {
    corps = await request.json();
  } catch {
    return refuser('Corps JSON attendu : { etape: "cv" | "offres" | "dossier", … }');
  }
  const data = (corps ?? {}) as Record<string, unknown>;
  const etape = typeof data.etape === "string" ? (data.etape as Etape) : null;
  if (!etape || !ETAPES.includes(etape)) return refuser(`Étape inconnue. Trois étapes existent : ${ETAPES.join(", ")}.`);

  const cvTexte = typeof data.cv === "string" ? data.cv.slice(0, CV_MAX) : "";

  if (etape === "cv") {
    if (cvTexte.trim().length < 120) {
      return refuser("Le CV est trop court pour être noté (minimum 120 caractères) : colle le texte complet, pas juste un titre.");
    }
    const cv = lireCv(cvTexte);
    return NextResponse.json({
      ok: true,
      etape,
      fonction: "lireCv",
      cv: {
        nom: cv.nom,
        email: cv.email,
        telephone: cv.telephone,
        liens: cv.liens,
        sections: cv.sections,
        motsCount: cv.motsCount,
        puces: cv.puces.length,
        pucesChiffrees: cv.pucesChiffrees,
        score: cv.score,
        mention: cv.mention,
        criteres: cv.criteres,
        trous: cv.trous,
        reecritures: cv.reecritures,
      },
      note: "La note est une somme : chaque critère porte ses points et sa raison. Deux appels sur le même texte donnent la même note.",
    });
  }

  if (etape === "offres") {
    const q = typeof data.q === "string" ? data.q.trim().slice(0, 80) : "";
    if (q.length < 3) return refuser("Donne un métier (trois caractères minimum) : « développeur react », « comptable », « graphiste ».");
    const max = typeof data.max === "number" && Number.isFinite(data.max) ? Math.max(1, Math.min(10, Math.round(data.max))) : 6;
    const recherche = await chercherOffres(q, max);
    return NextResponse.json({ ok: true, etape, fonction: "chercherOffres", recherche });
  }

  if (etape === "suivi") {
    const lignes = Array.isArray(data.lignes) ? data.lignes : null;
    if (!lignes) return refuser("Le suivi attend { lignes: [ … ] } — un tableau, même vide.");
    const aujourdhui = typeof data.aujourdhui === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.aujourdhui)
      ? data.aujourdhui
      : new Date().toISOString().slice(0, 10);
    const rendu = tableau(lignes, aujourdhui);
    return NextResponse.json({
      ok: true,
      etape,
      fonction: "tableau",
      suivi: rendu,
      statuts: STATUTS,
      ...(data.csv === true ? { csv: versCsv(rendu.lignes) } : {}),
    });
  }

  /* dossier */
  if (cvTexte.trim().length < 120) return refuser("Il faut le texte du CV (minimum 120 caractères) pour écrire une lettre qui ne soit pas un modèle vide.");
  const offre = data.offre as Partial<Offre> | undefined;
  if (!offre || typeof offre.titre !== "string" || typeof offre.url !== "string" || !/^https?:\/\//i.test(offre.url)) {
    return refuser("L'offre doit venir de l'étape 2 : { titre, url, source, societe, email?, motsCles?, urlVivante? }. Sans lien réel, il n'y a pas de dossier.");
  }
  const complete: Offre = {
    id: typeof offre.id === "string" ? offre.id : offre.url,
    titre: offre.titre.slice(0, 200),
    societe: typeof offre.societe === "string" ? offre.societe.slice(0, 120) : "",
    lieu: typeof offre.lieu === "string" ? offre.lieu.slice(0, 120) : "—",
    source: (typeof offre.source === "string" ? offre.source : "inconnue") as Offre["source"],
    url: offre.url,
    publie: typeof offre.publie === "string" ? offre.publie : null,
    description: typeof offre.description === "string" ? offre.description.slice(0, CV_MAX) : "",
    email: typeof offre.email === "string" ? offre.email : null,
    motsCles: Array.isArray(offre.motsCles) ? offre.motsCles.filter((mot): mot is string => typeof mot === "string").slice(0, 400) : [],
    urlVivante: typeof offre.urlVivante === "boolean" ? offre.urlVivante : null,
    score: typeof offre.score === "number" ? offre.score : 0,
  };
  const cv = lireCv(cvTexte);
  return NextResponse.json({ ok: true, etape, fonction: "preparerDossier", cv: { score: cv.score, mention: cv.mention, nom: cv.nom }, dossier: preparerDossier(cv, complete) });
}
