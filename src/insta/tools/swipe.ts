import hooks from "../data/hooks.json";
import { scoreHook } from "./hookscore";
import { median, pyRegex, words } from "./text";

/* swipe — ranks reels collected by hand by how far they beat their own
   account (views ÷ the account's usual views), names the hook formula each
   one used and scores the hook. Raw views are not evidence: 400k views on a
   2M account is a quiet day, on a 4k account it is something to copy.
   Port of swipe.py (instagram-agent-skill, MIT). Rows can be pasted from a
   phone: tab, "|" or ";" between the columns, and 48k / 1.2M are understood. */

type HookFormula = { id: number; name: string; template: string; example: string; on_screen: string; best_for: string; trap: string; match: string };
const DATA = hooks as unknown as { hooks: HookFormula[]; classify_order?: number[]; rules?: string[] };

export const HOOK_FORMULAS: HookFormula[] = DATA.hooks;
export const HOOK_RULES: string[] = DATA.rules ?? [];

const FORMULAS = (() => {
  const byId = new Map(DATA.hooks.map((hook) => [hook.id, hook]));
  const order = DATA.classify_order ?? [...byId.keys()].sort((a, b) => a - b);
  return order.flatMap((id) => {
    const hook = byId.get(id);
    if (!hook) return [];
    try {
      return [{ id: hook.id, name: hook.name, re: pyRegex(hook.match, "i") }];
    } catch {
      return [];
    }
  });
})();

export function classifyHook(hook: string): { id: number | null; name: string } {
  for (const formula of FORMULAS) if (formula.re.test(hook)) return { id: formula.id, name: formula.name };
  return { id: null, name: "unclassified" };
}

export type SwipeRow = {
  account: string;
  followers: number | null;
  median: number | null;
  views: number;
  hook: string;
  baseline: number;
  outlier: number | null;
  formulaId: number | null;
  formula: string;
  words: number;
  hookScore: number;
  hookVerdict: string;
};

export type SwipeReport = {
  baseline: "account median" | "follower count";
  n: number;
  accounts: number;
  reels: SwipeRow[];
  topFormulas: Array<[string, number]>;
  topHookScore: number | null;
  bottomHookScore: number | null;
  topWords: number | null;
  bottomWords: number | null;
  unclassified: number;
};

/** "48k" → 48000, "1.2M" → 1200000, "412,000" → 412000. */
export function parseCount(value: string | undefined): number | null {
  const text = (value ?? "").trim().toLowerCase().replace(/\s/g, "");
  if (!text) return null;
  const match = /^([0-9]+(?:[.,][0-9]+)?)([km])?$/.exec(text.replace(/,(?=[0-9]{3}\b)/g, ""));
  if (match) {
    const n = Number(match[1]!.replace(",", "."));
    return Math.round(n * (match[2] === "k" ? 1_000 : match[2] === "m" ? 1_000_000 : 1));
  }
  const digits = text.replace(/[^0-9]/g, "");
  return digits ? Number(digits) : null;
}

function splitRow(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes("|")) return line.split("|");
  return line.split(";");
}

export function readRows(raw: string): Array<Pick<SwipeRow, "account" | "followers" | "median" | "views" | "hook">> {
  const lines = raw.split("\n").filter((line) => line.trim() && !line.trimStart().startsWith("#"));
  if (!lines.length) return [];
  const head = splitRow(lines[0]!).map((cell) => cell.trim().toLowerCase());
  const hasHeader = head.includes("views") && head.includes("hook");
  const cols = hasHeader ? head : ["account", "followers", "median", "views", "hook"];
  const body = hasHeader ? lines.slice(1) : lines;
  const rows = [];
  for (const line of body) {
    const cells = splitRow(line).map((cell) => cell.trim());
    /* without a header, 4 cells mean no median column (swipe.py's default) */
    const names = !hasHeader && cells.length === 4 ? ["account", "followers", "views", "hook"] : cols;
    const record: Record<string, string> = {};
    names.forEach((name, index) => {
      record[name] = index === names.length - 1 && name === "hook" ? cells.slice(index).join(" | ") : (cells[index] ?? "");
    });
    const views = parseCount(record.views) ?? 0;
    const hook = (record.hook ?? "").replace(/^["“«]+|["”»]+$/g, "").trim();
    if (views && hook) rows.push({ account: record.account ?? "", followers: parseCount(record.followers), median: parseCount(record.median), views, hook });
  }
  return rows;
}

export function analyseSwipe(raw: string): SwipeReport | null {
  const rows = readRows(raw);
  if (!rows.length) return null;
  const usedMedian = rows.some((row) => row.median);
  const reels: SwipeRow[] = rows.map((row) => {
    const baseline = row.median || row.followers || 0;
    const formula = classifyHook(row.hook);
    const score = scoreHook(row.hook);
    return {
      ...row,
      baseline,
      outlier: baseline ? Math.round((row.views / baseline) * 100) / 100 : null,
      formulaId: formula.id,
      formula: formula.name,
      words: words(row.hook).length,
      hookScore: score.score,
      hookVerdict: score.verdict,
    };
  });
  reels.sort((a, b) => (b.outlier ?? 0) - (a.outlier ?? 0));
  const third = Math.max(1, Math.floor(reels.length / 3));
  const top = reels.slice(0, third);
  const bottom = reels.slice(-third);
  const counts = new Map<string, number>();
  for (const row of top) counts.set(row.formula, (counts.get(row.formula) ?? 0) + 1);
  const med = (items: SwipeRow[], pick: (row: SwipeRow) => number) => {
    const value = median(items.map(pick));
    return value === null ? null : Math.round(value * 10) / 10;
  };
  return {
    baseline: usedMedian ? "account median" : "follower count",
    n: reels.length,
    accounts: new Set(reels.map((row) => row.account)).size,
    reels,
    topFormulas: [...counts.entries()].sort((a, b) => b[1] - a[1]),
    topHookScore: med(top, (row) => row.hookScore),
    bottomHookScore: med(bottom, (row) => row.hookScore),
    topWords: med(top, (row) => row.words),
    bottomWords: med(bottom, (row) => row.words),
    unclassified: reels.filter((row) => row.formula === "unclassified").length,
  };
}
