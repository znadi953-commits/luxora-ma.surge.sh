import { createHash } from "node:crypto";

import { one, query, t } from "@/db";

/* The agent's memory of what you taught it.

   "Learn this" in the chat has to mean something a week later: the formation you
   pasted, the rule your boss gave you, the words your customers use, the price list.
   Each note is one row, per account, and every run gets the notes that matter for the
   question at hand — so the agent works from your material instead of guessing.

   Recall is lexical on purpose (titles, tags, words) because it is exact, instant, free
   and easy to explain: the page can show WHY a note was picked. */

export type Note = {
  id: string;
  title: string;
  body: string;
  source: string;
  tags: string[];
  created_at: string;
};

const MAX_NOTES = 120;
const MAX_BODY = 20_000;

const STOP = new Set(
  `the a an and or of to in on for with from is are was were be been it this that these those as at by
   le la les des du un une et ou de en pour avec sur dans est sont ce cette ces il elle ils elles
   dyal dial fi mn men 3la li ma had hadi hada howa hiya wa bach ana nta hna`.split(/\s+/),
);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[`*_[\]()<>"'’:,.;!?/\\|]+/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

function fingerprint(title: string, body: string, tags: string[]): string {
  return createHash("sha1").update(`${title.trim().toLowerCase()}|${body.trim().toLowerCase()}|${tags.join(",")}`).digest("hex").slice(0, 24);
}

function splitSections(body: string): { title: string; body: string }[] {
  const parts = body.split(/\n(?=#{1,3}\s|\d+[.)]\s|[-*]\s)/);
  const out: { title: string; body: string }[] = [];
  for (const part of parts) {
    const text = part.trim();
    if (text.length < 40) continue;
    const first = text.split("\n")[0].replace(/^#{1,3}\s*|^[-*]\s*|^\d+[.)]\s*/, "").trim();
    out.push({ title: first.slice(0, 120) || "Section", body: text });
  }
  return out.length ? out : [{ title: "Note", body }];
}

/** Saves what the user handed over. A long formation is cut into titled notes, so a
 *  single answer can cite the part that matters instead of dragging all of it. */
export async function remember(input: {
  userId: string;
  deviceId?: string | null;
  title: string;
  body: string;
  source?: string;
  tags?: string[];
}): Promise<{ saved: Note[]; skipped: number }> {
  const body = input.body.trim().slice(0, MAX_BODY);
  const title = (input.title.trim() || body.split("\n")[0] || "Note").slice(0, 140);
  if (body.length < 8) return { saved: [], skipped: 1 };
  const tags = [...new Set((input.tags ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
  const sections = body.length > 2_400 ? splitSections(body) : [{ title, body }];

  const saved: Note[] = [];
  let skipped = 0;
  for (const section of sections.slice(0, 8)) {
    const hash = fingerprint(section.title, section.body, tags);
    const existing = await one<{ id: string }>(
      `select id from ${t("mind_notes")} where user_id = $1 and hash = $2 limit 1`,
      [input.userId, hash],
    ).catch(() => null);
    if (existing) {
      skipped += 1;
      continue;
    }
    const rows = await query<Note>(
      `insert into ${t("mind_notes")} (id, user_id, device_id, title, body, source, tags, hash)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning id, title, body, source, tags, created_at`,
      [
        `n_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        input.userId,
        input.deviceId ?? "",
        section.title.slice(0, 140),
        section.body.slice(0, MAX_BODY),
        (input.source ?? "chat").slice(0, 40),
        tags,
        hash,
      ],
    );
    if (rows[0]) saved.push(rows[0]);
  }
  /* keep the shelf tidy: the oldest notes fall off, the newest 120 stay */
  await query(
    `delete from ${t("mind_notes")} where user_id = $1 and id not in (
       select id from ${t("mind_notes")} where user_id = $1 order by created_at desc limit ${MAX_NOTES})`,
    [input.userId],
  ).catch(() => null);
  return { saved, skipped };
}

export type Hit = Note & { score: number; why: string };

/** The notes that answer this question, best first. */
export async function recall(userId: string, question: string, limit = 6): Promise<Hit[]> {
  const notes = await query<Note>(
    `select id, title, body, source, tags, created_at from ${t("mind_notes")} where user_id = $1 order by created_at desc limit ${MAX_NOTES}`,
    [userId],
  ).catch(() => [] as Note[]);
  if (!notes.length) return [];
  const keys = [...new Set(words(question))];
  if (!keys.length) return notes.slice(0, Math.max(limit, 1)).map((note) => ({ ...note, score: 1, why: "recent" }));

  const hits: Hit[] = [];
  for (const note of notes) {
    const titleWords = words(`${note.title} ${note.tags.join(" ")}`);
    const bodyWords = words(note.body);
    const bodySet = new Set(bodyWords);
    let score = 0;
    const matched: string[] = [];
    for (const key of keys) {
      if (titleWords.some((word) => word === key || word.startsWith(key) || key.startsWith(word))) {
        score += 4;
        matched.push(key);
      } else if (bodySet.has(key)) {
        score += 2;
        matched.push(key);
      } else if (key.length >= 5 && bodyWords.some((word) => word.startsWith(key))) {
        score += 1;
        matched.push(key);
      }
    }
    const fresh = Date.now() - new Date(note.created_at).getTime() < 86_400_000 ? 0.5 : 0;
    if (score + fresh <= 0) continue;
    hits.push({ ...note, score: score + fresh, why: matched.slice(0, 4).join(", ") || "recent" });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** What the agent carries into every run: short, titled, cheap on context. */
export async function briefing(userId: string, question: string, limit = 5): Promise<string> {
  const hits = await recall(userId, question, limit);
  if (!hits.length) return "";
  const lines = hits.map((hit) => `- ${hit.title}: ${hit.body.replace(/\s+/g, " ").slice(0, 240)}`);
  return `WHAT THIS ACCOUNT TAUGHT YOU (their own material — trust it over general knowledge when they disagree):\n${lines.join("\n")}`;
}

export async function stats(userId: string): Promise<{
  count: number;
  titles: { id: string; title: string; source: string; at: string; preview: string }[];
}> {
  const rows = await query<{ id: string; title: string; source: string; body: string; created_at: string }>(
    `select id, title, source, body, created_at from ${t("mind_notes")} where user_id = $1 order by created_at desc limit ${MAX_NOTES}`,
    [userId],
  ).catch(() => []);
  return {
    count: rows.length,
    titles: rows.map((row) => ({
      id: row.id,
      title: row.title,
      source: row.source,
      at: row.created_at,
      /* enough to recognise the note in the sheet without loading the whole formation */
      preview: (row.body ?? "").slice(0, 600),
    })),
  };
}

export async function forget(userId: string, id?: string): Promise<number> {
  const rows = id
    ? await query<{ id: string }>(`delete from ${t("mind_notes")} where user_id = $1 and id = $2 returning id`, [userId, id])
    : await query<{ id: string }>(`delete from ${t("mind_notes")} where user_id = $1 returning id`, [userId]);
  return rows.length;
}
