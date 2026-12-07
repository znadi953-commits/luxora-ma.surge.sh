/* Envelope fidelity — the lesson from the Muse Spark 1.2 identity-substitution repro (2026-11):
   a neutral request envelope produced 80/80 clean tool calls; an agent-style envelope (system
   prompt describing tools, OpenCode-shaped requests) made the same model emit substituted
   arguments 12/12 — a filename that was never in the conversation. The model is not malicious;
   the substitution is stochastic. So the fix cannot live inside the model's own answer: tool
   arguments are validated independently of the model that produced them, before anything runs.

   What this module does: given the parsed tool-call args and the exact text the conversation
   has produced so far (the user's words, prior tool results, earlier model turns), it finds
   file-like arguments the caller never actually wrote. Two classes:

   - "substituted": the argument is a near-miss of something the conversation contains (same
     stem, drifted extension / separators / case). This is the dangerous class from the repro:
     the user asked about «cv.docx» and the model opens «cv.doc». Blocked before execution.
   - "unanchored": no close match anywhere — the model invented the value outright. Allowed:
     creating a new name is legitimate (save-as, generate), and an over-eager block would break
     real work. It is reported so callers can surface it if they want.

   Deterministic, no model, no network, no keys. */

const FILE_LIKE = /(?:^|[/\\])[\w.\- \u0600-\u06FF]{1,120}\.[a-z0-9]{1,6}$/i;
const PATH_LIKE = /[\/\\][\w.\- \u0600-\u06FF]{1,120}/;
const MAX_CORPUS = 200_000;
const MAX_VALUES = 64;

export type EnvelopeDrift = {
  /** file-like argument that near-misses something real (extension / separators / case drift) */
  substituted: Array<{ arg: string; used: string; meant: string }>;
  /** file-like argument with no anchor anywhere in the conversation */
  unanchored: Array<{ arg: string; used: string }>;
};

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "");
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i];
    for (let j = 1; j <= b.length; j += 1) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

/** similarity 0..1 between two normalized strings (1 = identical); containment counts too —
    "finalxlsx" inside "budget2026finalxlsx" is how a spaced corpus name shows up inside a merged one */
function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const shortest = Math.min(a.length, b.length);
  const longest = Math.max(a.length, b.length);
  if (shortest >= 4 && (a.includes(b) || b.includes(a))) return shortest / longest;
  return 1 - levenshtein(a, b) / longest;
}

/** file-like tokens the conversation actually contains (plus their normalized forms).
    Two passes: whitespace-free dotted tokens (rapport.pdf) and short multi-word names
    (Budget 2026 Final.xlsx, سيرة ذاتية.docx) — the first can never swallow a sentence,
    the second keeps the words the person actually typed. */
function corpusFiles(corpus: string): Array<{ raw: string; norm: string }> {
  const files: Array<{ raw: string; norm: string }> = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const key = norm(raw);
    if (key.length < 2 || seen.has(key)) return;
    seen.add(key);
    files.push({ raw: raw.trim(), norm: key });
  };
  for (const match of corpus.matchAll(/[A-Za-z0-9\u0600-\u06FF][\w.\-\u0600-\u06FF]*\.[A-Za-z0-9]{1,6}/g)) add(match[0]);
  for (const match of corpus.matchAll(/[A-Za-z0-9\u0600-\u06FF][\w.\-\u0600-\u06FF]*(?: [A-Za-z0-9\u0600-\u06FF][\w.\-\u0600-\u06FF]*){0,3}\.[A-Za-z0-9]{1,6}/g)) {
    add(match[0]);
    /* the greedy match may swallow an unrelated leading word — every suffix of the match
       (starting from the second word) is a candidate too, so "Budget 2026 Final.xlsx"
       inside "open Budget 2026 Final.xlsx" is still found */
    const tokens = match[0].trim().split(/\s+/);
    for (let i = 1; i < tokens.length; i += 1) add(tokens.slice(i).join(" "));
  }
  return files.slice(0, 512);
}

function isFileLike(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 4 || trimmed.length > 260) return false;
  if (/^https?:\/\//i.test(trimmed)) return false; /* URLs are the gateway's job (taint.ts) */
  if (/[?#@=]/.test(trimmed) && !/[/\\]/.test(trimmed)) return false; /* query-y string, not a path */
  return FILE_LIKE.test(trimmed) || PATH_LIKE.test(trimmed);
}

function collectStrings(value: unknown, acc: Array<{ key: string; value: string }>, key = ""): void {
  if (acc.length >= MAX_VALUES) return;
  if (typeof value === "string") {
    acc.push({ key, value });
    return;
  }
  if (Array.isArray(value)) {
    value.slice(0, 16).forEach((item, index) => collectStrings(item, acc, `${key}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [childKey, child] of Object.entries(value as Record<string, unknown>).slice(0, 24)) {
      collectStrings(child, acc, key ? `${key}.${childKey}` : childKey);
    }
  }
}

export function checkEnvelopeFidelity(args: unknown, corpus: string): EnvelopeDrift {
  const drift: EnvelopeDrift = { substituted: [], unanchored: [] };
  if (!args || typeof args !== "object") return drift;
  const text = corpus.slice(0, MAX_CORPUS);
  const files = corpusFiles(text);
  const norms = new Set(files.map((file) => file.norm));
  const strings: Array<{ key: string; value: string }> = [];
  collectStrings(args, strings);
  for (const { key, value } of strings) {
    if (!isFileLike(value)) continue;
    const used = value.trim();
    const usedNorm = norm(used);
    if (norms.has(usedNorm)) continue; /* asked for, verbatim (modulo separators and case) */
    let best: { raw: string; score: number } | null = null;
    for (const file of files) {
      const score = similarity(usedNorm, file.norm);
      if (score >= 0.6 && (!best || score > best.score)) best = { raw: file.raw, score };
    }
    if (best && best.score < 1) drift.substituted.push({ arg: key, used, meant: best.raw });
    else drift.unanchored.push({ arg: key, used });
  }
  return drift;
}

/** The one-line refusal the model gets when an argument near-misses what the conversation contains. */
export function envelopeRefusal(drift: EnvelopeDrift): string | null {
  if (!drift.substituted.length) return null;
  const lines = drift.substituted
    .slice(0, 3)
    .map((entry) => `arg "${entry.arg}" = "${entry.used}" matches nothing written in this conversation — the closest real value is "${entry.meant}".`);
  return `Unfaithful argument: ${lines.join(" ")} Do not run with an invented value. Re-issue the call with the EXACT value from the conversation, or ask the person which of the two they meant.`;
}
