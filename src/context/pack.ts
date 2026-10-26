/* Long context, for real — the packing half.

   Claude-class models read a whole book in one pass because their window is enormous. The free
   models Zin can reach serve windows between 8k and 1M tokens, so "read it all" cannot mean "paste
   it all": it has to mean *the whole source is held, and every answer is drawn from the parts that
   matter, with the parts that were dropped named out loud*.

   Three moves, all measurable:
   1. SPLIT — a document is cut on its own structure (headings, then paragraphs, then sentences),
      with overlap, so no chunk starts in the middle of an argument.
   2. SELECT — a question selects the chunks that match it (lexical BM25-ish scoring) and the
      neighbours around them, until the budget is full.
   3. PACK — if the answer needs the whole thing rather than the matching parts, the document is
      summarised in passes (map) and the summaries are summarised again (reduce) until one request
      fits. The numbers of every step are returned, never guessed. */

export type Chunk = { seq: number; heading: string; body: string; tokens: number };

/** Roughly 3.6 characters per token for mixed Latin/Darija/Arabic text — the estimate every
 *  budget in this feature is built on, and it is labelled as an estimate everywhere it is shown. */
export function tokensOf(text: string): number {
  return Math.max(0, Math.round((text ?? "").length / 3.6));
}

const STOP = new Set(
  `the a an and or of to in on for with from is are was were be been it this that these those as at by
   le la les des du un une et ou de en pour avec sur dans est sont ce cette ces il elle ils elles
   dyal dial fi mn men 3la li ma had hadi hada howa hiya wa bach ana nta hna f kayn wach chno kifach
   kimh fn`.split(/\s+/),
);

export function words(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[`*_[\]()<>"'’:,.;!?/\\|{}=+$#@~^]+/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** Cut on the document's own shape. A heading starts a section; a section taller than the
 *  budget is cut on blank lines, then on sentences, keeping one sentence of overlap. */
export function split(input: string, options: { maxChars?: number; heading?: boolean } = {}): Chunk[] {
  const maxChars = options.maxChars ?? 3_200;
  const text = (input ?? "").replace(/\r\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
  if (!text) return [];

  /* markdown headings when there are any, otherwise blank-line blocks */
  const hasHeadings = /^#{1,4}\s+\S/m.test(text);
  const sections: { heading: string; body: string }[] = [];
  if (hasHeadings) {
    const parts = text.split(/\n(?=#{1,4}\s+\S)/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const firstLine = trimmed.split("\n")[0];
      const heading = firstLine.replace(/^#{1,4}\s*/, "").trim().slice(0, 140);
      sections.push({ heading, body: trimmed });
    }
  } else {
    for (const block of text.split(/\n\n+/)) {
      const trimmed = block.trim();
      if (trimmed) sections.push({ heading: "", body: trimmed });
    }
  }

  const chunks: Chunk[] = [];
  const push = (heading: string, body: string) => {
    const clean = body.trim();
    if (!clean) return;
    chunks.push({ seq: chunks.length, heading: heading.slice(0, 140), body: clean, tokens: tokensOf(clean) });
  };

  for (const section of sections) {
    if (section.body.length <= maxChars) {
      push(section.heading, section.body);
      continue;
    }
    let buffer = "";
    for (const paragraph of section.body.split(/\n\n+/)) {
      if ((buffer + "\n\n" + paragraph).length <= maxChars) {
        buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
        continue;
      }
      if (buffer) push(section.heading, buffer);
      if (paragraph.length <= maxChars) {
        buffer = paragraph;
        continue;
      }
      /* a single paragraph over the budget: cut on sentences, one sentence of overlap */
      const sentences = paragraph.match(/[^.!?\n]+[.!?]?/g) ?? [paragraph];
      buffer = "";
      for (const sentence of sentences) {
        if ((buffer + " " + sentence).length > maxChars && buffer) {
          push(section.heading, buffer);
          const tail = buffer.slice(-200);
          buffer = `${tail} ${sentence}`.trim();
        } else {
          buffer = buffer ? `${buffer} ${sentence}` : sentence;
        }
      }
    }
    if (buffer) push(section.heading, buffer);
  }
  return chunks;
}

function scoreChunk(chunk: Chunk, keys: string[], documentFrequency: Map<string, number>, total: number): number {
  if (!keys.length) return 1;
  const body = chunk.body.toLowerCase();
  const heading = chunk.heading.toLowerCase();
  let score = 0;
  for (const key of keys) {
    const inBody = body.split(key).length - 1;
    if (inBody === 0) continue;
    const df = documentFrequency.get(key) ?? 1;
    const idf = Math.log(1 + total / df);
    /* a hit in the heading says more than a hit in a paragraph */
    const weight = heading.includes(key) ? 2.4 : 1;
    score += weight * idf * (1 + Math.log(inBody));
  }
  /* a long chunk should not win just by being long */
  return score / Math.sqrt(Math.max(1, chunk.tokens / 120));
}

export type Selection = {
  picked: Chunk[];
  tokens: number;
  /** chunks that matched, out of every chunk in the document */
  matched: number;
  total: number;
  droppedTokens: number;
  coverage: number;
};

/** The chunks that answer this question, biggest score first, inside the budget. Neighbours of a
 *  picked chunk come along when there is room — an answer rarely ends at a chunk boundary. */
export function select(chunks: Chunk[], question: string, budgetTokens: number): Selection {
  const keys = [...new Set(words(question))];
  const df = new Map<string, number>();
  for (const key of keys) df.set(key, chunks.filter((chunk) => chunk.body.toLowerCase().includes(key)).length);
  const ranked = chunks
    .map((chunk) => ({ chunk, score: scoreChunk(chunk, keys, df, chunks.length) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked: Chunk[] = [];
  const seen = new Set<number>();
  let tokens = 0;
  const take = (chunk: Chunk) => {
    if (seen.has(chunk.seq) || tokens + chunk.tokens > budgetTokens) return;
    seen.add(chunk.seq);
    picked.push(chunk);
    tokens += chunk.tokens;
  };
  for (const entry of ranked) {
    take(entry.chunk);
    const neighbour = chunks.find((chunk) => chunk.seq === entry.chunk.seq + 1);
    if (neighbour && tokens + neighbour.tokens <= budgetTokens * 0.92) take(neighbour);
    if (tokens >= budgetTokens * 0.9) break;
  }
  const total = chunks.reduce((sum, chunk) => sum + chunk.tokens, 0);
  return {
    picked: picked.sort((a, b) => a.seq - b.seq),
    tokens,
    matched: ranked.length,
    total: chunks.length,
    droppedTokens: Math.max(0, total - tokens),
    coverage: total ? Math.round((tokens / total) * 100) : 0,
  };
}

/** A map step that must fit: the opening of the batch plus the sentences that carry the most of
 *  the batch's own vocabulary (a cheap extractive summary — no model, no cost). */
export function compress(chunk: Chunk, targetTokens: number): string {
  if (chunk.tokens <= targetTokens) return chunk.body;
  const targetChars = Math.max(400, Math.round(targetTokens * 3.6));
  const sentences = chunk.body.match(/[^.!?\n]+[.!?]?/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [chunk.body];
  const keys = new Set(words(chunk.body).slice(0, 400));
  const scored = sentences.map((sentence, index) => {
    const own = words(sentence);
    const unique = own.filter((word) => keys.has(word)).length;
    const hit = own.length ? unique / Math.sqrt(own.length) : 0;
    /* the first and last sentences of a section usually say what it is and what it concludes */
    const edge = index === 0 || index === sentences.length - 1 ? 1.6 : 1;
    return { sentence, score: hit * edge, index };
  });
  const ordered = [...scored].sort((a, b) => b.score - a.score);
  const keep = new Set<number>();
  let used = 0;
  for (const entry of ordered) {
    if (used + entry.sentence.length + 1 > targetChars) break;
    keep.add(entry.index);
    used += entry.sentence.length + 1;
  }
  return sentences
    .map((sentence, index) => (keep.has(index) ? sentence : ""))
    .filter(Boolean)
    .join(" ")
    .slice(0, targetChars);
}

export type MapReducePass = { round: number; input: number; chunks: number; output: number };

/** Fits a document into one request by summarising passes until it is small enough. The caller
 *  supplies `summarise`, so the same code works with any free model. */
export async function packWhole(
  chunks: Chunk[],
  options: { budgetTokens: number; summarise: (text: string, round: number) => Promise<string>; maxRounds?: number },
): Promise<{ text: string; passes: MapReducePass[]; tokens: number }> {
  const passes: MapReducePass[] = [];
  let current = chunks.map((chunk) => (chunk.heading ? `## ${chunk.heading}\n${chunk.body}` : chunk.body));
  let total = tokensOf(current.join("\n\n"));
  let round = 1;
  const maxRounds = options.maxRounds ?? 4;

  while (total > options.budgetTokens && round <= maxRounds) {
    /* batches sized so each summary request stays comfortably inside the window */
    const batchTokens = Math.max(1_500, Math.round(options.budgetTokens * 0.75));
    const batches: string[][] = [];
    let batch: string[] = [];
    let size = 0;
    for (const part of current) {
      const tokens = tokensOf(part);
      if (size + tokens > batchTokens && batch.length) {
        batches.push(batch);
        batch = [];
        size = 0;
      }
      batch.push(part);
      size += tokens;
    }
    if (batch.length) batches.push(batch);

    const summaries: string[] = [];
    for (const item of batches) {
      const text = item.join("\n\n");
      const target = Math.max(260, Math.round(options.budgetTokens / Math.max(2, batches.length)));
      const summary = await options.summarise(text.slice(0, Math.round(batchTokens * 3.6)), round).catch(() => compress({ seq: 0, heading: "", body: text, tokens: tokensOf(text) }, target));
      summaries.push(summary);
    }
    const output = tokensOf(summaries.join("\n\n"));
    passes.push({ round, input: total, chunks: batches.length, output });
    current = summaries;
    total = output;
    round += 1;
  }

  return { text: current.join("\n\n").slice(0, Math.round(options.budgetTokens * 4)), passes, tokens: total };
}

/** What actually went into the request — the number the page prints instead of "read it all". */
export function coverageLine(input: { chars: number; tokens: number; sent: number; budget: number }): string {
  const sentTokens = Math.min(input.tokens, input.budget);
  const pct = input.tokens ? Math.round((sentTokens / input.tokens) * 100) : 100;
  return `${input.tokens.toLocaleString("en-US")} tokens in the source · ${sentTokens.toLocaleString("en-US")} sent (${pct}%) · budget ${input.budget.toLocaleString("en-US")} · est. ${input.chars.toLocaleString("en-US")} chars`;
}

/** The step that makes a long source readable when the words do not match: the outline of every
 *  section goes to a free model, small batches at a time, and it names the sections that could
 *  hold the answer. This is a real read of the document's shape — not a guess from the first
 *  10% — and it is what turns "nothing matched" into "§47 is probably it, open it whole". */
export async function locate(
  question: string,
  outline: { docId: string; seq: number; label: string }[],
  ask: (prompt: string) => Promise<string>,
  options: { batch?: number; max?: number } = {},
): Promise<{ docId: string; seq: number }[]> {
  const batch = options.batch ?? 60;
  const max = options.max ?? 4;
  const picks: { docId: string; seq: number }[] = [];
  const add = (entry: { docId: string; seq: number } | undefined) => {
    if (!entry || picks.length >= max) return;
    if (!picks.some((pick) => pick.docId === entry.docId && pick.seq === entry.seq)) picks.push(entry);
  };

  for (let start = 0; start < outline.length && picks.length < max; start += batch) {
    const slice = outline.slice(start, start + batch);
    const list = slice.map((entry, index) => `${index + 1}. ${entry.label}`).join("\n");
    const prompt =
      `SECTIONS OF A DOCUMENT, one line each:\n${list}\n\nQUESTION: ${question}\n\n` +
      "Which of these sections could contain the answer, or the closest thing to it? " +
      "Reply with the line numbers only, best first, comma separated, at most 4. " +
      "If none of them is about this at all, reply exactly: NONE";
    let reply = await ask(prompt).catch(() => "");
    /* one retry, asked a simpler way: a free model that answered NONE while the answer was right
       there is the most common failure of this pass, and asking again costs a fraction of a cent */
    if (!/\d/.test(reply)) {
      reply = await ask(
        `A document has these sections:\n${list}\n\nThe user asks: ${question}\n\n` +
          "Name the numbers of the sections that talk about the same subject, even loosely. Numbers only.",
      ).catch(() => "");
    }
    if (/^\s*NONE\s*$/i.test(reply.trim())) continue;
    for (const number of (reply.match(/\d+/g) ?? []).map(Number)) {
      if (number >= 1 && number <= slice.length) add(slice[number - 1]);
    }
  }

  /* still nothing: fall back to the words, but on the labels only — a section called "المادة 47"
     answers "ash kayn f l-madda 47" without any model being involved */
  if (!picks.length) {
    const keys = words(question).filter((word) => word.length > 3);
    for (const entry of outline) {
      const label = entry.label.toLowerCase();
      if (keys.some((key) => label.includes(key))) add({ docId: entry.docId, seq: entry.seq });
      if (picks.length >= Math.min(2, max)) break;
    }
  }
  return picks;
}
