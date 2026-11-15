/* The benchmark — the numbers on the page are produced here, by the code that serves the search.
 *
 * The poster's layer 4 says "evaluation (Ragas, TruLens)". A retrieval system that is judged by how
 * confident its own description sounds is the failure mode. So there is a small labelled set: eight
 * documents, twelve questions, each question with the id of the chunk that actually answers it. For
 * every stage the bench reports recall@3 and MRR, and it reports them even when they are unflattering.
 *
 * The corpus is written about this studio on purpose: it is the text the site would really index, and
 * questions deliberately reuse few of the document's words, which is what makes the weak spots show.
 */

import { build, retrieve, type Doc, type Stage, type Strategy } from "./pipeline";
import type { Built } from "./pipeline";

export type Corpus = { docs: Doc[]; questions: { q: string; answers: string[]; note?: string }[] };

export const CORPUS: Corpus = {
  docs: [
    {
      id: "devis",
      source: "guide/devis",
      heading: "Faire un devis qui tient",
      text: `# Faire un devis qui tient

Un devis marocain se juge sur trois lignes : le prix, le délai, et ce qui n'est pas inclus. Un devis sans délai de validité est une invitation à négocier contre vous : écrivez « valable 15 jours ».

Le prix se donne en MAD, TTC, jamais « à partir de ». Si le client compare deux offres, il compare le total, pas le taux horaire.

La TVA au Maroc est de 20 % sur la plupart des services. Une facture sans numéro d'ice est refusée par un grand compte.

Ce qui n'est pas inclus se dit avant la signature : hébergement, nom de domaine, révisions au-delà de deux, traduction.`,
    },
    {
      id: "retrieval",
      source: "guide/retrieval",
      heading: "Hybrid search and reranking",
      text: `# Hybrid search and reranking

Keyword search (BM25) is precise when the words match and blind when they do not. A vector search reaches synonyms but drifts on numbers, names and rare terms.

Reciprocal Rank Fusion combines the two rankings by position only, with a constant of 60, so a keyword rank and a cosine score never have to be compared directly.

A reranker is a second, slower pass over the top of the list: query-term coverage, how close the terms sit, whether the heading carries one. That is the cheap half of a cross-encoder and it usually moves the first relevant chunk up by one or two places.

Chunk size decides recall more than the model does. Too small and the answer is split; too large and the vector is an average of four topics.`,
    },
    {
      id: "voix",
      source: "guide/voice",
      heading: "La voix sans clé",
      text: `# La voix sans clé

Trois cents voix neuronales s'obtiennent sans compte chez Microsoft Edge : le texte part, un fichier audio revient, en moins de deux secondes pour une phrase courte.

Quand l'allocation gratuite est épuisée, une voix synthétique calculée ici prend le relais : elle est robotique, elle ne chante pas, et elle ne dépend d'aucun service.

La dictée fonctionne dans l'autre sens : le navigateur transcrit, le serveur ne reçoit que du texte. Une darija en lettres arabes est comprise et la réponse revient en arabe standard.`,
    },
    {
      id: "prix",
      source: "guide/tarifs",
      heading: "Les quatre prix",
      text: `# Les quatre prix

Le site vitrine coûte 4 900 MAD et prend sept jours : cinq pages, mobile d'abord, un formulaire qui enregistre vraiment, et l'audit livré avec.

L'audit seul coûte 1 500 MAD et rend un rapport chiffré : ce qui bloque, ce que ça coûte de ne pas le corriger.

La vidéo verticale de trente secondes coûte 2 500 MAD, montage et sous-titres compris.

L'accompagnement mensuel coûte 3 000 MAD par mois, sans engagement, et se résilie par un message.

Aucun de ces prix n'est « à partir de » : ce sont les prix.`,
    },
    {
      id: "linux",
      source: "guide/linux",
      heading: "Find and grep",
      text: `# Find and grep

find walks the filesystem and prints paths; grep searches inside files. They are not interchangeable and the mistake costs an hour.

\`find . -name "*.ts" -newermt "-2 days"\` lists the TypeScript files touched in the last two days.

\`grep -rn "TODO" src --include="*.ts"\` prints every match with its line number.

To search text in files whose names you do not know, pipe the first into the second: \`find . -name "*.md" | xargs grep -l "devis"\`.

Ripping out a folder without thinking is rm -rf; the warning comes before the command, never after.`,
    },
    {
      id: "securite",
      source: "guide/securite",
      heading: "Ce qu'un audit de sécurité regarde",
      text: `# Ce qu'un audit de sécurité regarde

Un en-tête Content-Security-Policy qui autorise 'unsafe-inline' sur les scripts ne protège presque rien.

Un cookie de session sans HttpOnly peut être lu par un script injecté ; sans Secure il traverse le réseau en clair ; sans SameSite il part avec une requête venue d'ailleurs.

Les fichiers exposés coûtent cher : .env, .git, un dump .sql, un backup .zip à la racine. La moitié des fuites réelles tient dans cette liste.

Un audit ne teste pas l'intrusion : il lit ce que le serveur répond et dit ce qui manque. Un test d'intrusion demande une autorisation écrite.`,
    },
    {
      id: "agents",
      source: "guide/agents",
      heading: "Une équipe, pas un prompt",
      text: `# Une équipe, pas un prompt

Donner le même objectif à quatre spécialistes en parallèle et laisser un manager écrire la réponse bat une seule question large, à condition que le manager voie leurs notes et non leurs conclusions.

Une boucle qui s'arrête quand le budget de temps est atteint vaut mieux qu'une boucle qui n'a pas de fin : un run de 300 secondes maximum, chaque étape écrite.

Ce qui ne peut pas être annulé attend un accord : publier une page, enregistrer un outil dans le compte, écrire dans une base que des inconnus peuvent modifier.

Un critic relit la réponse et cherche la phrase qui affirme plus que ce que les outils ont rendu.`,
    },
    {
      id: "video",
      source: "guide/video",
      heading: "Monter une vidéo verticale",
      text: `# Monter une vidéo verticale

Neuf seizièmes, 1080 par 1920, sous-titres dans la zone sûre : un texte à moins de 120 pixels du bord est mangé par l'interface.

Les trois premières secondes décident : un plan qui bouge, une phrase qui promet, pas de logo.

Un plan de coupe toutes les deux secondes tient l'attention ; un plan de six secondes l'endort.

Le son se normalise à -14 LUFS pour les plateformes sociales. Une voix trop forte fatigue, une voix trop faible fait sortir.`,
    },
  ],
  questions: [
    { q: "Quel est le prix d'un site vitrine, et en combien de jours ?", answers: ["prix"] },
    { q: "Comment combiner une recherche par mots-clés et une recherche vectorielle ?", answers: ["retrieval"] },
    { q: "Est-ce que le site peut parler même quand la clé gratuite est finie ?", answers: ["voix"] },
    { q: "Quelle commande liste les fichiers modifiés depuis deux jours ?", answers: ["linux"] },
    { q: "Quels réglages de cookie protègent une session ?", answers: ["securite"] },
    { q: "Combien de temps dure une réponse d'agent avant de s'arrêter ?", answers: ["agents"] },
    { q: "Quel volume sonore pour une vidéo destinée à Instagram et TikTok ?", answers: ["video"] },
    { q: "Quel taux de TVA sur les services au Maroc ?", answers: ["devis"] },
    { q: "Pourquoi découper un document en morceaux de taille moyenne ?", answers: ["retrieval"] },
    { q: "Qui relit la réponse pour vérifier qu'elle n'invente pas ?", answers: ["agents"] },
    { q: "Quel dispositif empêche un texte du bord d'être coupé à l'écran ?", answers: ["video"], note: "la zone sûre" },
    { q: "Une page sans en-tête de sécurité est-elle vraiment protégée ?", answers: ["securite"] },
  ],
};

export type StageScore = { stage: string; recall: number; mrr: number; hits: number };

export type BenchResult = {
  chunks: number;
  docs: number;
  questions: number;
  strategies: { strategy: Strategy; size: number; chunks: number; stages: StageScore[] }[];
  best: string;
  ms: number;
};

function score(stageHits: { chunk: { docId: string } }[], answers: string[]): { hit: boolean; rank: number } {
  const rank = stageHits.findIndex((hit) => answers.includes(hit.chunk.docId));
  return { hit: rank >= 0, rank: rank >= 0 ? rank + 1 : 0 };
}

function evaluate(index: Built, corpus: Corpus, k = 3): StageScore[] {
  const stages: Stage[] = ["keyword", "vector", "fused", "reranked"];
  const totals = new Map<string, { hit: number; mrr: number; hits: number }>();
  for (const stage of stages) totals.set(stage, { hit: 0, mrr: 0, hits: 0 });
  for (const question of corpus.questions) {
    const result = retrieve(index, question.q, { k: 10 });
    const map: Record<Stage, { chunk: { docId: string } }[]> = {
      keyword: result.keyword,
      vector: result.vector,
      fused: result.fused,
      reranked: result.reranked,
    };
    for (const stage of stages) {
      const top = map[stage].slice(0, k);
      const { hit, rank } = score(top, question.answers);
      const cell = totals.get(stage)!;
      cell.hit += hit ? 1 : 0;
      cell.mrr += hit ? 1 / rank : 0;
      cell.hits += hit ? 1 : 0;
    }
  }
  const n = Math.max(1, corpus.questions.length);
  return stages.map((stage) => {
    const cell = totals.get(stage)!;
    return { stage, recall: Number((cell.hit / n).toFixed(3)), mrr: Number((cell.mrr / n).toFixed(3)), hits: cell.hits };
  });
}

/** Runs the whole grid the page shows: three chunking strategies × the four stages. */
export function bench(corpus: Corpus = CORPUS, k = 3): BenchResult {
  const began = Date.now();
  const strategies: BenchResult["strategies"] = [];
  for (const strategy of ["fixed", "semantic", "hierarchical"] as Strategy[]) {
    for (const size of [600, 900, 1400]) {
      const index = build(corpus.docs, { strategy, size });
      strategies.push({ strategy, size, chunks: index.chunks.length, stages: evaluate(index, corpus, k) });
    }
  }
  const flat = strategies.flatMap((row) => row.stages.filter((cell) => cell.stage === "reranked").map((cell) => ({ row, cell })));
  flat.sort((a, b) => b.cell.mrr - a.cell.mrr || b.cell.recall - a.cell.recall);
  const winner = flat[0];
  return {
    chunks: strategies[0]?.chunks ?? 0,
    docs: corpus.docs.length,
    questions: corpus.questions.length,
    strategies,
    best: winner ? `${winner.row.strategy} · ${winner.row.size} car · MRR ${winner.cell.mrr}` : "—",
    ms: Date.now() - began,
  };
}
