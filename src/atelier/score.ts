import { MIN_SUBJECT_OVERLAP, subjectOverlap, terms } from "./text";
import type { Brief, Idea, Scored, Source } from "./types";

export { terms } from "./text";

/* Le tri — de l'arithmétique, pas un modèle.
 *
 * Choisir « la meilleure idée » est exactement l'endroit où un assistant se met à raconter. Ici il n'y
 * a pas de modèle : quatre termes, des poids écrits en clair, et une note sur 100 que la page affiche
 * avec son détail. Un client peut donc refaire le calcul à la main — et le contester.
 *
 *   terme    3,0 · recouvrement entre le sujet et la source (mots pleins, pas les mots vides)
 *   profondeur 2,0 · une source qui dit 40 mots vaut moins qu'une source qui en dit 400
 *   moteur   1,5 · une note déjà apprise dans le compte et un livre du studio passent avant un fil d'actu
 *   fraîcheur 1,0 · l'actualité fraîche est un avantage pour un sujet daté, un handicap pour un concept
 */

/* Tokenization is shared with retrieval: Arabic stopwords, attached conjunctions and the definite
 * article must be treated the same way on both sides of the comparison. */

/** How much of the subject the source actually talks about, 0 → 1.
 * The goal is deliberately excluded: « compare », « cite real sources » or « honestly » are delivery
 * instructions, not evidence that a page is about the subject. */
export function overlap(brief: Brief, source: Source): number {
  return subjectOverlap(brief.topic, `${source.title} ${source.line}`);
}

const ENGINE_WEIGHT: Record<Source["engine"], number> = {
  vault: 1,
  brain: 0.95,
  wiki: 0.7,
  news: 0.55,
};

/** the four terms, each 0 → 1, and the weighted note on 100 */
export function scoreSource(brief: Brief, source: Source): Scored {
  const term = overlap(brief, source);
  const depth = Math.min(1, terms(source.line).length / 60);
  const engine = ENGINE_WEIGHT[source.engine] ?? 0.5;
  /* a dated topic wants freshness; a timeless one does not. "2026", "prix", "aujourd'hui" ask for news */
  const dated = /\b(20\d\d|aujourd|actuel|recent|récent|nouveau|prix|tarif|today|latest|trend)\b/i.test(brief.topic);
  const recency = source.engine === "news" ? (dated ? 1 : 0.35) : source.engine === "wiki" ? 0.6 : 0.5;

  const raw = term * 3 + depth * 2 + engine * 1.5 + recency * 1;
  return {
    source,
    score: Math.round((raw / 7.5) * 100),
    why: {
      term: Math.round(term * 100),
      depth: Math.round(depth * 100),
      engine: Math.round(engine * 100),
      recency: Math.round(recency * 100),
    },
  };
}

/** The tri: highest note first, ties broken by the order the engines returned them.
 *
 * A respectable engine cannot rescue an off-topic page. A source must cover at least 20% of the
 * meaningful subject vocabulary, not merely contain « المغرب », « Maroc » or an instruction word.
 * With no candidate above that gate the run honestly reports that it found no idea. */
export function rank(brief: Brief, sources: Source[]): Scored[] {
  const seen = new Set<string>();
  const unique = sources.filter((source) => {
    const key = source.url || source.title.toLowerCase();
    if (seen.has(key) || !source.title.trim()) return false;
    seen.add(key);
    return true;
  });
  return unique
    .map((source) => scoreSource(brief, source))
    .filter((entry) => overlap(brief, entry.source) >= MIN_SUBJECT_OVERLAP)
    .sort((a, b) => b.score - a.score);
}

const ANGLES: Record<string, string> = {
  text: "L'angle à écrire : ce que la source affirme, ce qu'elle ne prouve pas, et la phrase qui manque.",
  image: "L'angle visuel : une seule idée par image, un sujet, un décor, zéro texte illisible.",
  video: "L'angle en mouvement : un plan d'ouverture, un geste, une fin qui se retient.",
  film: "L'angle du film : la même source, racontée en trente secondes, une scène par phrase.",
  site: "L'angle du site : la promesse en haut de page, la preuve au milieu, le prix visible.",
  app: "L'angle de l'outil : une seule tâche faite mieux que partout ailleurs, hors ligne d'abord.",
  algorithm: "L'angle de l'algorithme : l'entrée, la sortie, et le cas où il se trompe.",
  plan: "L'angle du plan : trois étapes, un responsable, une date — pas sept cases.",
};

/** the best idea: the top note, plus the angle of the first kind the brief asked for */
export function pickIdea(brief: Brief, scored: Scored[], limit = 5): { ideas: Idea[]; picked: Idea | null } {
  const angleFor = ANGLES[brief.kinds[0] ?? "text"] ?? ANGLES.text;
  const ideas = scored.slice(0, limit).map((entry, index) => ({
    id: `idee-${index + 1}`,
    title: entry.source.title,
    angle: angleFor,
    score: entry.score,
    sources: [entry.source.url].filter(Boolean),
  }));
  const picked = ideas.length ? ideas.reduce((best, idea) => (idea.score > best.score ? idea : best)) : null;
  return { ideas, picked };
}
