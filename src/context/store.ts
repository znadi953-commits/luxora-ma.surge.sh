/* Long context, the stored half.

   A document the user asks the agent to read whole is kept once (per account), cut into chunks and
   answered from — so the second question about the same book costs one query, not another upload.
   Nothing leaves this database; the chunks are only sent to a free model when a question is asked,
   and only the ones that match. */

import { createHash } from "node:crypto";

import { query, t } from "@/db";
import { locate, select, split, tokensOf, words, type Chunk } from "@/context/pack";

export type Doc = {
  id: string;
  title: string;
  source: string;
  chars: number;
  tokens: number;
  chunks: number;
  created_at: string;
};

const MAX_DOC_CHARS = 900_000;
const MAX_DOCS = 24;

function id(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function ingest(input: {
  userId: string;
  title: string;
  text: string;
  source?: string;
}): Promise<{ doc: Doc; replaced: boolean } | { error: string }> {
  const text = (input.text ?? "").replace(/\r\n/g, "\n").trim();
  if (text.length < 200) return { error: "That is too short to be a document — paste at least a few paragraphs (200 characters)." };
  /* truncating a document silently is the bug this feature exists to avoid: if it does not fit,
     say so with the number instead of quietly reading the first part of it */
  if (text.length > MAX_DOC_CHARS) {
    return {
      error: `That document is ${text.length.toLocaleString("en-US")} characters; the limit is ${MAX_DOC_CHARS.toLocaleString("en-US")} per document. Split it into parts (for example by year or by chapter) and send each one.`,
    };
  }
  const body = text;

  const hash = createHash("sha1").update(`${input.title}|${body}`).digest("hex").slice(0, 20);
  const existing = await query<{ id: string }>(`select id from ${t("ctx_docs")} where user_id = $1 and hash = $2 limit 1`, [input.userId, hash]).catch(() => []);
  if (existing.length) {
    const [doc] = await query<Doc>(
      `select id, title, source, chars, tokens, chunks, created_at from ${t("ctx_docs")} where id = $1`,
      [existing[0].id],
    );
    return { doc, replaced: true };
  }

  const count = await query<{ n: string }>(`select count(*)::text as n from ${t("ctx_docs")} where user_id = $1`, [input.userId]).catch(() => [{ n: "0" }]);
  if (Number(count[0]?.n ?? 0) >= MAX_DOCS) {
    /* oldest goes: the cap is on the account, not on the feature */
    const oldest = await query<{ id: string }>(`select id from ${t("ctx_docs")} where user_id = $1 order by created_at asc limit 1`, [input.userId]).catch(() => []);
    if (oldest[0]) {
      await query(`delete from ${t("ctx_chunks")} where doc_id = $1`, [oldest[0].id]).catch(() => []);
      await query(`delete from ${t("ctx_docs")} where id = $1`, [oldest[0].id]).catch(() => []);
    }
  }

  const docId = id("d");
  const chunks = split(body, { maxChars: 3_400 });
  const doc: Doc = {
    id: docId,
    title: (input.title || "Untitled document").slice(0, 160),
    source: input.source ?? "paste",
    chars: body.length,
    tokens: tokensOf(body),
    chunks: chunks.length,
    created_at: new Date().toISOString(),
  };
  await query(
    `insert into ${t("ctx_docs")} (id, user_id, title, source, chars, tokens, chunks, hash) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [docId, input.userId, doc.title, doc.source, doc.chars, doc.tokens, doc.chunks, hash],
  );
  /* one insert per batch of 40 chunks: a book is ~200 chunks, not 200 round trips */
  for (let start = 0; start < chunks.length; start += 40) {
    const batch = chunks.slice(start, start + 40);
    const values: unknown[] = [];
    const rows = batch.map((chunk, index) => {
      values.push(`${docId}_${chunk.seq}`, docId, input.userId, chunk.seq, chunk.heading, chunk.body, chunk.tokens);
      const base = index * 7;
      return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7})`;
    });
    await query(
      `insert into ${t("ctx_chunks")} (id, doc_id, user_id, seq, heading, body, tokens) values ${rows.join(",")}`,
      values,
    );
  }
  return { doc, replaced: false };
}

export async function listDocs(userId: string): Promise<Doc[]> {
  return query<Doc>(
    `select id, title, source, chars, tokens, chunks, created_at from ${t("ctx_docs")} where user_id = $1 order by created_at desc limit 30`,
    [userId],
  ).catch(() => []);
}

export async function dropDoc(userId: string, docId?: string): Promise<number> {
  const docs = docId
    ? await query<{ id: string }>(`delete from ${t("ctx_docs")} where user_id = $1 and id = $2 returning id`, [userId, docId]).catch(() => [])
    : await query<{ id: string }>(`delete from ${t("ctx_docs")} where user_id = $1 returning id`, [userId]).catch(() => []);
  if (docs.length) {
    if (docId) await query(`delete from ${t("ctx_chunks")} where user_id = $1 and doc_id = $2`, [userId, docId]).catch(() => undefined);
    else await query(`delete from ${t("ctx_chunks")} where user_id = $1`, [userId]).catch(() => undefined);
  }
  return docs.length;
}

export type Answer = {
  question: string;
  text: string;
  /** the chunks that were put in front of the model, with their heading and offsets */
  cites: { doc: string; seq: number; heading: string; tokens: number; score: number }[];
  tokens: number;
  coverage: number;
  docs: number;
  chunks: number;
};

type Row = { doc_id: string; seq: number; heading: string; body: string; tokens: number };

async function loadRows(userId: string): Promise<Row[]> {
  return query<Row>(
    `select doc_id, seq, heading, body, tokens from ${t("ctx_chunks")} where user_id = $1 order by doc_id, seq limit 4000`,
    [userId],
  ).catch(() => []);
}

/** The label a citation carries: which document, which section of it, and its own heading. */
function shape(rows: Row[], chosen: Row[], docs: Doc[], tokens: number) {
  const titles = new Map(docs.map((doc) => [doc.id, doc.title]));
  /* seq is the section's own number in its document, so a citation points at §47 and not at
     "the third chunk we happened to send" */
  const chunks: Chunk[] = chosen.map((row) => ({
    seq: row.seq,
    heading: `${titles.get(row.doc_id) ?? "document"} §${row.seq + 1}${row.heading ? ` — ${row.heading}` : ""}`,
    body: row.body,
    tokens: row.tokens,
  }));
  const total = rows.reduce((sum, row) => sum + row.tokens, 0);
  return { chunks, docs, coverage: total ? Math.round((tokens / total) * 100) : 0, total, sections: rows.length };
}

/** Pull the chunks that matter for a question, across every document the account holds. */
export async function gather(userId: string, question: string, budgetTokens = 6_000): Promise<{ chunks: Chunk[]; docs: Doc[]; coverage: number; total: number; sections: number }> {
  const docs = await listDocs(userId);
  if (!docs.length) return { chunks: [], docs, coverage: 0, total: 0, sections: 0 };
  const rows = await loadRows(userId);
  if (!rows.length) return { chunks: [], docs, coverage: 0, total: 0, sections: 0 };

  const flat: Chunk[] = rows.map((row, index) => ({ seq: index, heading: row.heading, body: row.body, tokens: row.tokens }));
  const picked = select(flat, question, budgetTokens);
  const chosen = picked.picked.map((chunk) => rows[chunk.seq]);
  return shape(rows, chosen, docs, picked.tokens);
}

/** Every section of every document, as a one-line label — cheap enough to send whole to a free
 *  model so it can say *which* sections might answer a question the words did not match. */
export async function outline(userId: string): Promise<{ docId: string; seq: number; label: string }[]> {
  const docs = await listDocs(userId);
  const titles = new Map(docs.map((doc) => [doc.id, doc.title]));
  const rows = await query<{ doc_id: string; seq: number; heading: string; body: string; tokens: number }>(
    `select doc_id, seq, heading, left(body, 320) as body, tokens from ${t("ctx_chunks")} where user_id = $1 order by doc_id, seq limit 4000`,
    [userId],
  ).catch(() => []);
  return rows.map((row) => ({
    docId: row.doc_id,
    seq: row.seq,
    label: `${titles.get(row.doc_id) ?? "document"} §${row.seq + 1}${row.heading ? ` — ${row.heading}` : ""} · ${row.body.replace(/\s+/g, " ").slice(0, 200)}`,
  }));
}

/** Open exactly the sections a pass over the outline chose, whole, plus the section after each. */
export async function gatherSeqs(
  userId: string,
  picks: { docId: string; seq: number }[],
  budgetTokens = 8_000,
): Promise<{ chunks: Chunk[]; docs: Doc[]; coverage: number; total: number; sections: number }> {
  const docs = await listDocs(userId);
  const rows = await loadRows(userId);
  if (!rows.length || !picks.length) return { chunks: [], docs, coverage: 0, total: 0, sections: rows.length };
  const byKey = new Map(rows.map((row) => [`${row.doc_id}:${row.seq}`, row]));
  const chosen: Row[] = [];
  const seen = new Set<string>();
  let tokens = 0;
  const take = (row: Row | undefined) => {
    if (!row) return;
    const key = `${row.doc_id}:${row.seq}`;
    if (seen.has(key) || tokens + row.tokens > budgetTokens) return;
    seen.add(key);
    chosen.push(row);
    tokens += row.tokens;
  };
  for (const pick of picks) {
    take(byKey.get(`${pick.docId}:${pick.seq}`));
    take(byKey.get(`${pick.docId}:${pick.seq + 1}`));
  }
  const ordered = chosen.sort((a, b) => (a.doc_id === b.doc_id ? a.seq - b.seq : a.doc_id.localeCompare(b.doc_id)));
  return shape(rows, ordered, docs, tokens);
}

/** Search by meaning, then — only when the words miss — read the outline and open the sections the
 *  model names. One entry point, so the page and the agent tool behave identically. */
/** The sections that are unlike the others: the ones carrying a name, a number or a date that the
 *  rest of the document does not repeat.
 *
 *  This is the cheap, model-free half of long-context search, and it is the half that survives a
 *  question in another language: a model reading 50 near-identical boilerplate clauses cannot tell
 *  which one matters, but a counter can. §47 held "12,000" and "14 March 2027" while the other
 *  forty-nine sections repeated the same sentence — a term nobody else uses is exactly where an
 *  answer hides. */
function distinctive(rows: Row[], limit = 3): number[] {
  if (rows.length < 6) return [];
  const bags = rows.map((row) => new Set(words(row.body)));
  const df = new Map<string, number>();
  for (const bag of bags) for (const token of bag) df.set(token, (df.get(token) ?? 0) + 1);
  const scored = rows.map((_row, index) => {
    let score = 0;
    for (const token of bags[index]) {
      const seen = df.get(token) ?? 1;
      /* a term in one or two sections is a signal; a term everywhere is grammar */
      if (seen <= Math.max(2, Math.round(rows.length * 0.06))) score += Math.log(rows.length / seen);
    }
    return { index, score: score / Math.sqrt(Math.max(20, bags[index].size)) };
  });
  const best = scored.filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  /* a flat distribution means the document has no distinctive section: say so by returning nothing */
  if (best.length < 2 || best[0].score <= 0) return [];
  return best.map((entry) => entry.index);
}

/** Search by meaning; when the words only *sort of* match — a handful of common terms and none of
 *  the question's own — that is a miss dressed as a hit, and the outline is read instead.
 *
 *  This is what a real query taught us: a Darija question against an Arabic contract picked sections
 *  1, 2, 6 and 7 because they repeated the word "الالتزامات", and the answer came back "it is not in
 *  the document" while §47 sat there with the number. A weak match is a miss. */
export async function gatherOrLocate(
  userId: string,
  question: string,
  budgetTokens: number,
  ask: (prompt: string) => Promise<string>,
): Promise<{ chunks: Chunk[]; docs: Doc[]; coverage: number; total: number; sections: number; found: "words" | "outline" | "none"; located?: number }> {
  const first = await gather(userId, question, budgetTokens);
  if (!first.total) return { ...first, found: "none" };

  const asked = words(question).filter((word) => word.length > 3);
  const matched = new Set(words(first.chunks.map((chunk) => chunk.body).join(" \n ")).slice(0, 400));
  const hit = asked.length ? asked.filter((word) => matched.has(word)).length : 0;
  const strength = asked.length ? hit / asked.length : 0;
  const weak = first.chunks.length === 0 || strength < 0.34;

  if (!weak) return { ...first, found: "words" };

  const rows = await loadRows(userId);
  const picks = await locate(question, await outline(userId), ask);
  /* the model's picks, plus the sections that carry vocabulary nothing else in the document uses:
     between the two, a clause that hides among forty boilerplate neighbours is found even when the
     question and the document share no word at all */
  const chosen = [...picks];
  const fromModel = chosen.length;
  for (const index of distinctive(rows)) {
    const row = rows[index];
    if (row && !chosen.some((pick) => pick.docId === row.doc_id && pick.seq === row.seq)) chosen.push({ docId: row.doc_id, seq: row.seq });
  }
  if (!chosen.length) return { ...first, found: first.chunks.length ? "words" : "none" };
  const opened = await gatherSeqs(userId, chosen, Math.max(budgetTokens, 8_000));
  return { ...opened, found: opened.chunks.length ? "outline" : "none", located: fromModel };
}
