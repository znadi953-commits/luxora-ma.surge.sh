import type { AtelierRun } from "./types";

/* Le reçu d'exécution — la réponse au seul trou que l'article appelle « FinOps ».
 *
 * Un studio qui vend des livrables à 900, 1 500 ou 6 900 MAD n'a pas besoin d'un tableau de bord
 * FinOps : il a besoin de prouver, ligne par ligne, ce qui a été appelé et ce que ça a pris. Le reçu
 * est donc une liste, pas un graphique :
 *
 *   mission · outil · secondes annoncées · ce que l'outil facture · état réel
 *
 * Deux règles, les mêmes que partout dans ce dossier :
 *   1. ce qui est écrit vient du catalogue d'outils (`cost()` de chaque outil), jamais d'une
 *      constante recopiée à la main ;
 *   2. une mission qui n'a pas tourné apparaît quand même, avec son état — un reçu qui cache une
 *      ligne est un reçu faux.
 */

export type ReceiptRow = {
  id: string;
  tool: string;
  kind: string;
  seconds: number;
  /** the features the tool bills, as its own cost() names them */
  features: string[];
  state: string;
  /** what came out, when something did */
  delivered: boolean;
};

export type Receipt = {
  rows: ReceiptRow[];
  /** seconds announced, all missions together */
  seconds: number;
  /** how many missions actually ran */
  ran: number;
  /** the features, deduplicated, with how many times each was asked for */
  features: { feature: string; count: number }[];
  /** what the person actually paid, when the route charged (empty in plan mode) */
  charged?: string;
};

export function receiptFor(run: AtelierRun, charged?: string): Receipt {
  const rows: ReceiptRow[] = run.missions.map((mission) => ({
    id: mission.id,
    tool: mission.tool || "—",
    kind: mission.kind,
    seconds: mission.needs,
    features: mission.costs,
    state: mission.state,
    delivered: mission.state === "faite",
  }));

  const counts = new Map<string, number>();
  for (const row of rows) for (const feature of row.features) counts.set(feature, (counts.get(feature) ?? 0) + 1);

  return {
    rows,
    seconds: rows.reduce((total, row) => total + row.seconds, 0),
    ran: rows.filter((row) => row.state === "faite" || row.state === "ratee").length,
    features: [...counts.entries()].map(([feature, count]) => ({ feature, count })),
    charged,
  };
}

/** the receipt as the report prints it: a table a client can paste into a quote */
export function receiptMarkdown(run: AtelierRun, charged?: string): string[] {
  const receipt = receiptFor(run, charged);
  if (!receipt.rows.length) return [];

  const lines = [
    "## Le reçu",
    "",
    "| mission | outil | annoncé | facturé | état |",
    "|---|---|---|---|---|",
    ...receipt.rows.map(
      (row) =>
        `| ${row.id} | ${row.tool} | ${row.seconds} s | ${row.features.length ? row.features.join(", ") : "rien (brief)"} | ${row.state} |`,
    ),
    "",
    `**Total annoncé** : ${receipt.seconds} s · ${receipt.ran} mission(s) lancée(s) sur ${receipt.rows.length}.`,
    receipt.features.length
      ? `**Jetons** : ${receipt.features.map((entry) => `${entry.count}× ${entry.feature}`).join(" · ")}.`
      : "**Jetons** : aucun — ce brief ne lance que des briefs.",
  ];
  if (charged) lines.push(`**Débit réel** : ${charged}.`);
  else lines.push("**Débit réel** : aucun (mode plan — rien n'a été facturé).");
  return lines;
}
