/* 💰 Agent « Predictive Financial Life-Event » du chat des visiteurs.
   Version honnête et exécutable de l'idée : aucune surveillance silencieuse,
   aucune donnée bancaire, aucun flux marché inventé. Le visiteur DONNE ses
   chiffres (revenu, épargne, dépenses des derniers mois) ; le code calcule —
   moyenne, tendance, piste d'épargne (runway), et projection sous des
   scénarios d'inflation ÉTIQUETÉS hypothèses (0 %, le taux qu'il cite,
   +10 %). Chaque nombre du rapport est un calcul visible, pas une opinion
   de modèle. Le bug classique de ce pattern (branche « stable » qui ne
   retourne rien) est évité : les trois verdicts retournent un texte. */

export const FINANCE_INTENT =
  /(crise financière|crise financiere|أزمة مالية|ازمة مالية|تنبؤ مالي|تنبؤ بالأزمات|prévoir mes dépenses|prevoir mes depenses|mon budget (du mois|mensuel)|مصاريفي غادي|مصاريفي|dépenses dépassent|depenses depassent|épargne.*mois|epargne.*mois|financial crisis|predict.*(expense|financ)|runway)/i;

export type FinanceInput = { income: number; savings: number; expenses: number[]; inflationRate: number };
export type FinanceReport = {
  avgExpense: number; trendPct: number; runwayMonths: number;
  scenarios: { label: string; adjusted: number; deficit: number }[];
  verdict: "CRISE PROBABLE" | "TENSION" | "STABLE SOUS SURVEILLANCE";
  cushionGap: number; monthlySaveNeeded: number; cutNeededPct: number;
};

const num = (s: string) => Number(s.replace(/[\s_]/g, "").replace(",", "."));

/** Extraction déterministe des chiffres donnés par le visiteur.
    Tokenisation prudente : « 12 000 » est un montant, « 4000, 4500 » est une
    liste — un motif glouton confondrait les deux. Ordre : liste des dépenses
    (segment après « dépenses : ») d'abord, revenu et épargne ancrés ensuite. */
const AMOUNT_RX = /\d{1,3}(?:[ \u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;
function amounts(segment: string): number[] {
  return [...segment.matchAll(AMOUNT_RX)].map((m) => num(m[0])).filter((v) => Number.isFinite(v));
}

export function parseFinanceInput(text: string): FinanceInput | null {
  const incomeM = /(?:revenu|salaire|income|je gagne|كنربح|دخلي|راتبي|كنشد)\D{0,24}?(\d{1,3}(?:[ \u202f]\d{3})+|\d+)/i.exec(text);
  const income = incomeM ? num(incomeM[1]) : null;
  let savings: number | null = null;
  const savAfter = /(?:épargne|epargne|économies|economies|savings|مدخرات)\s*(?::|=|de|هو)?\s*(\d{1,3}(?:[ \u202f]\d{3})+|\d+)/i.exec(text);
  const savBefore = /(\d{1,3}(?:[ \u202f]\d{3})+|\d+)\s*(?:MAD|DH|درهم|€|\$)\s+d['’]\s*(?:épargne|epargne)/i.exec(text);
  if (savAfter) savings = num(savAfter[1]);
  else if (savBefore) savings = num(savBefore[1]);
  const pct = /(\d+(?:[.,]\d+)?)\s*%/.exec(text);
  const inflationRate = pct ? num(pct[1]) / 100 : 0.05;
  let expenses: number[] = [];
  const seg = /(?:dépenses|depenses|مصاريف|كنصرف|expenses)[^:：]*[:：]\s*([^.;]+)/i.exec(text);
  if (seg) expenses = amounts(seg[1]).filter((v) => v >= 50);
  if (!expenses.length) {
    const used = new Set([income, savings].filter((v): v is number => v !== null));
    expenses = amounts(text).filter((v) => v >= 50 && !used.has(v));
  }
  if (income === null || income <= 0 || expenses.length === 0) return null;
  return { income, savings: savings ?? 0, expenses: expenses.slice(0, 12), inflationRate };
}

export function predictFinancialLife(input: FinanceInput): FinanceReport {
  const { income, savings, expenses, inflationRate } = input;
  const avgExpense = expenses.reduce((a, b) => a + b, 0) / expenses.length;
  const head = expenses.slice(0, Math.max(1, Math.floor(expenses.length / 2)));
  const tail = expenses.slice(-head.length);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const trendPct = head.length && tail.length ? ((avg(tail) - avg(head)) / avg(head)) * 100 : 0;
  const runwayMonths = avgExpense > 0 ? savings / avgExpense : 0;
  const scenarios = [
    { label: "sans inflation (0 %)", rate: 0 },
    { label: `inflation ${Math.round(inflationRate * 100)} % (votre hypothèse)`, rate: inflationRate },
    { label: "inflation forte (10 %, hypothèse)", rate: 0.10 },
  ].map((s) => {
    const adjusted = avgExpense * (1 + s.rate);
    return { label: s.label, adjusted, deficit: Math.max(0, adjusted - income) };
  });
  const mid = scenarios[1];
  const verdict: FinanceReport["verdict"] = mid.deficit > 0 ? "CRISE PROBABLE" : runwayMonths < 2 ? "TENSION" : "STABLE SOUS SURVEILLANCE";
  const cushionGap = Math.max(0, avgExpense * 3 - savings);
  const monthlySaveNeeded = cushionGap / 6;
  const cutNeededPct = mid.deficit > 0 ? (mid.deficit / avgExpense) * 100 : 0;
  return { avgExpense, trendPct, runwayMonths, scenarios, verdict, cushionGap, monthlySaveNeeded, cutNeededPct };
}

const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");

export function formatFinancialReport(text: string): string {
  const input = parseFinanceInput(text);
  if (!input) {
    return [
      "💰 **Agent Predictive Financial Life-Event** (calculs déterministes sur VOS chiffres — aucune donnée bancaire, aucune surveillance, aucun taux de marché inventé).",
      "",
      "Il me manque des chiffres pour calculer. Donnez-les en une phrase, par exemple :",
      "« Mon revenu est de 12 000 MAD, j'ai 15 000 MAD d'épargne, mes dépenses des 4 derniers mois : 4 000, 4 500, 4 300, 11 500 MAD, inflation 8 %. »",
      "",
      "Je calculerai alors : dépense moyenne, tendance, mois de piste d'épargne, projection sous 3 scénarios d'inflation étiquetés hypothèses, et un plan chiffré (coupe nécessaire, coussin à reconstruire).",
    ].join("\n");
  }
  const r = predictFinancialLife(input);
  const lines = [
    "💰 **Agent Predictive Financial Life-Event** — analyse calculée par le code (`predictFinancialLife`) sur les chiffres que vous venez de donner. Aucune donnée bancaire connectée, aucun taux de marché réel : les inflations ci-dessous sont des hypothèses étiquetées.",
    "",
    `**Vos données** — revenu : ${fmt(input.income)} · épargne : ${fmt(input.savings)} · dépenses (${input.expenses.length} mois) : ${input.expenses.map(fmt).join(", ")}`,
    "",
    "**Calculs**",
    `- Dépense moyenne : **${fmt(r.avgExpense)} / mois**`,
    `- Tendance récente : **${r.trendPct >= 0 ? "+" : ""}${r.trendPct.toFixed(1)} %** (seconde moitié vs première moitié)`,
    `- Piste d'épargne : **${r.runwayMonths.toFixed(1)} mois** de dépenses couvertes par l'épargne`,
    "",
    "**Projection (dépense moyenne ajustée vs revenu)**",
    ...r.scenarios.map((s) => `- ${s.label} : ${fmt(s.adjusted)} / mois${s.deficit > 0 ? ` → **déficit ${fmt(s.deficit)}**` : " → dans le revenu ✔️"}`),
    "",
    `## Verdict : ${r.verdict}`,
  ];
  if (r.verdict === "CRISE PROBABLE") {
    lines.push(
      `Le scénario central dépasse votre revenu. Plan chiffré : réduire les dépenses d'environ **${r.cutNeededPct.toFixed(0)} %** (≈ ${fmt((r.avgExpense * r.cutNeededPct) / 100)} / mois, à chercher d'abord dans les postes non essentiels : abonnements, achats impulsifs, sorties), reporter les gros achats non urgents, et traiter le mois exceptionnel à part plutôt que comme la nouvelle norme.`,
    );
  } else if (r.verdict === "TENSION") {
    lines.push(
      `Pas de déficit projeté, mais le coussin est mince (moins de 2 mois). Objectif : reconstruire un coussin de 3 mois de dépenses — il manque **${fmt(r.cushionGap)}**, soit environ **${fmt(r.monthlySaveNeeded)} / mois pendant 6 mois**. Premier levier habituel : les abonnements et dépenses récurrentes non utilisées.`,
    );
  } else {
    lines.push(
      `Aucun déficit projeté dans les 3 scénarios et coussin ≥ 2 mois : situation stable sous surveillance. Le geste qui protège le plus : revérifier ces mêmes chiffres chaque mois — c'est le changement de tendance, pas un mois isolé, qui annonce une crise.`,
    );
  }
  lines.push("", "_Limites : projection = moyenne × (1 + inflation hypothétique). Elle ignore revenus variables, dépenses annuelles (assurances, fêtes, rentrée) et chocs réels ; un conseiller financier humain reste la référence pour les décisions engageantes._");
  return lines.join("\n");
}
