/* Les bibliothèques libres — ajoutées à la demande du propriétaire, à la
   place des sites de téléchargement de livres piratés.

   Deux sources 100 % légales, lues en direct, sans clé :
   - Project Gutenberg (domaine public) via le catalogue Gutendex : titre,
     auteur, résumé public et lien vers le livre complet sur gutenberg.org.
     On n'héberge ni ne copie aucun texte : le livre se lit chez Gutenberg.
   - OpenStax (Rice University, licences CC BY) : manuels universitaires
     gratuits, liste vérifiée une à une (URL contrôlées le 2026-10-23).

   Ce module ne promet que ce qu'il fait : trouver le bon livre libre et
   donner son lien d'origine. */

export type OpenBook = {
  source: string;
  title: string;
  detail?: string;
  url: string;
};

export const OPENSTAX: { title: string; subject: string; url: string }[] = [
  { title: "Calculus Volume 1", subject: "calculus math mathematics analysis derivatives integrals calcul mathematiques maths analyse derivees integrales", url: "https://openstax.org/details/books/calculus-volume-1" },
  { title: "Algebra and Trigonometry 2e", subject: "algebra trigonometry math mathematics equations functions algebre trigonometrie mathematiques maths equations fonctions", url: "https://openstax.org/details/books/algebra-and-trigonometry-2e" },
  { title: "Prealgebra 2e", subject: "prealgebra math arithmetic basics numbers prealgebre mathematiques arithmetique nombres bases", url: "https://openstax.org/details/books/prealgebra-2e" },
  { title: "Introductory Statistics 2e", subject: "statistics probability data math statistiques probabilites donnees mathematiques maths", url: "https://openstax.org/details/books/introductory-statistics-2e" },
  { title: "University Physics Volume 1", subject: "physics mechanics science motion energy physique mecanique sciences mouvement energie", url: "https://openstax.org/details/books/university-physics-volume-1" },
  { title: "Chemistry 2e", subject: "chemistry science atoms molecules reactions chimie sciences atomes molecules reactions", url: "https://openstax.org/details/books/chemistry-2e" },
  { title: "Biology 2e", subject: "biology science life cells evolution biologie sciences vie cellules evolution", url: "https://openstax.org/details/books/biology-2e" },
  { title: "Concepts of Biology", subject: "biology science life introduction cells biologie sciences vie cellules introduction", url: "https://openstax.org/details/books/concepts-biology" },
  { title: "Astronomy 2e", subject: "astronomy space science stars planets universe astronomie espace sciences etoiles planetes univers", url: "https://openstax.org/details/books/astronomy-2e" },
  { title: "Psychology 2e", subject: "psychology mind behavior science psychologie esprit comportement sciences", url: "https://openstax.org/details/books/psychology-2e" },
  { title: "Principles of Economics 2e", subject: "economics economy markets money business economie marches argent commerce entreprise", url: "https://openstax.org/details/books/principles-economics-2e" },
  { title: "Introduction to Sociology 2e", subject: "sociology society culture social sociologie societe culture social sciences", url: "https://openstax.org/details/books/introduction-sociology-2e" },
];

/* Références ajoutées par le propriétaire : des livres gratuits à LIRE chez
   l'éditeur/les auteurs (contenu protégé — on indexe le titre et le lien,
   jamais le texte). */
export const REFERENCE_BOOKS: { title: string; subject: string; url: string; source: string }[] = [
  {
    title: "Deep Learning — Goodfellow, Bengio & Courville",
    subject: "deep learning apprentissage profond neural networks réseaux de neurones neurones machine learning intelligence artificielle ia ml dl réseaux",
    url: "https://www.deeplearningbook.org/",
    source: "deeplearningbook.org (lecture gratuite chez les auteurs)",
  },
];

export function matchReferenceBooks(question: string, limit = 2): OpenBook[] {
  const q = new Set(topicTerms(question).split(" ").filter(Boolean));
  return REFERENCE_BOOKS.map((b) => {
    const words = new Set(`${b.title} ${b.subject}`.toLowerCase().split(/[^a-z0-9à-ÿ]+/).filter(Boolean));
    let score = 0;
    for (const w of q) if (words.has(w)) score += 1;
    return { b, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ b }) => ({ source: b.source, title: b.title, detail: "lecture gratuite en ligne · texte non copié", url: b.url }));
}

const STOP = new Set(
  "learn learning book books livre livres gratuit gratuite free pour apprendre veux veut voudrais bghit ktab kitab كتاب كتب تعلم apprendre cours donne donner cherche chercher rechercher trouver trouve lire lis moi read reading give show find want looking".split(" "),
);

export function topicTerms(question: string): string {
  return question
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w))
    .slice(0, 4)
    .join(" ");
}

/** OpenStax : correspondance lexicale titre/sujet (déterministe, hors ligne). */
export function matchOpenStax(question: string, limit = 3): OpenBook[] {
  const q = new Set(topicTerms(question).split(" ").filter(Boolean));
  return OPENSTAX.map((b) => {
    const words = new Set(`${b.title} ${b.subject}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    let score = 0;
    for (const w of q) if (words.has(w)) score += 1;
    return { b, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ b }) => ({ source: "OpenStax" as const, title: b.title, detail: "OpenStax · CC BY · gratuit", url: b.url }));
}

type GutendexBook = {
  id: number;
  title: string;
  authors?: { name: string }[];
  languages?: string[];
  download_count?: number;
};

const gutCache = new Map<string, { at: number; books: OpenBook[] }>();
const GUT_TTL = 60 * 60 * 1000;

async function fetchGutendex(terms: string): Promise<GutendexBook[]> {
  for (let attempt = 0; attempt < 1; attempt++) {
    try {
      const answer = await fetch(`https://gutendex.com/books/?search=${encodeURIComponent(terms)}`, {
        headers: { "User-Agent": "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)", Accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
        cache: "no-store",
      });
      if (!answer.ok) continue;
      const data = (await answer.json()) as { results?: GutendexBook[] };
      if (data.results?.length) return data.results;
    } catch { /* Gutendex est parfois lent : un second essai, puis on laisse tomber */ }
  }
  return [];
}

/** Project Gutenberg via Gutendex : le catalogue vivant, jamais le texte copié. */
export async function searchGutenberg(question: string, limit = 5): Promise<OpenBook[]> {
  const terms = topicTerms(question);
  if (!terms) return [];
  const cached = gutCache.get(terms);
  if (cached && Date.now() - cached.at < GUT_TTL) return cached.books;
  /* Gutendex cherche en ET logique : « Charles dickens » marche, « donne-moi
     Charles dickens lire » non. On essaie large, puis on resserre. */
  const parts = terms.split(" ").filter(Boolean);
  const variants = [terms, parts.slice(-2).join(" "), parts.slice(-1).join("")].filter((v, i, a) => v && a.indexOf(v) === i);
  let results: GutendexBook[] = [];
  for (const variant of variants) {
    results = await fetchGutendex(variant);
    if (results.length) break;
  }
  const books = [...results]
    .sort((a, b) => (b.download_count ?? 0) - (a.download_count ?? 0))
    .slice(0, limit)
    .map((b) => ({
      source: "Project Gutenberg" as const,
      title: b.title,
      detail: [b.authors?.map((a) => a.name).join(", "), b.languages?.length ? `langues : ${b.languages.join(", ")}` : ""].filter(Boolean).join(" · "),
      url: `https://www.gutenberg.org/ebooks/${b.id}`,
    }));
  if (books.length) gutCache.set(terms, { at: Date.now(), books });
  return books;
}
