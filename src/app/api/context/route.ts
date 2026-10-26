import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { dropDoc, gatherOrLocate, ingest, listDocs } from "@/context/store";
import { coverageLine, tokensOf } from "@/context/pack";
import { routeChatComplete } from "@/router/engine";

/* /api/context — the long-context half of the agent.

   POST { action: "ingest", text | url, title? }   → the whole source, stored and indexed
   POST { action: "ask", q, budget? }              → an answer drawn from the chunks that match,
                                                      with the citations and the coverage
   POST { action: "list" } / { action: "drop", id } → what the account holds, and forgetting it

   The point is not "a bigger window": it is that a 300k-character source is *readable* — every
   question selects the parts that matter, the parts that were left out are counted, and a citation
   points at the chunk the sentence came from. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 40;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  return true;
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article)>/gi, "\n")
    .replace(/<h([1-6])[^>]*>/gi, (_, level: string) => `\n${"#".repeat(Number(level))} `)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function fromUrl(url: string): Promise<{ text: string; title: string } | { error: string }> {
  const clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) return { error: "The address must start with https://" };
  try {
    const response = await fetch(clean, {
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; ZinReader/1.0)", accept: "text/html,text/plain,*/*" },
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return { error: `That page answered ${response.status}.` };
    const type = response.headers.get("content-type") ?? "";
    const raw = (await response.text()).slice(0, 1_200_000);
    const title = /<title[^>]*>([^<]{2,160})<\/title>/i.exec(raw)?.[1]?.trim() ?? new URL(clean).hostname;
    const text = /html/i.test(type) ? htmlToText(raw) : raw;
    if (text.length < 200) return { error: "That page has almost no text on the server side (it probably draws itself with JavaScript). Open it and paste the text instead." };
    return { text, title };
  } catch (error) {
    return { error: `The page could not be opened: ${error instanceof Error ? error.message.slice(0, 90) : "unknown"}` };
  }
}

const ASK_SYSTEM = `You answer from the material given to you and from nothing else. The material IS part of the
user's document — sections of it, chosen because they may answer the question. Rules:
- Read the material before judging it. If a sentence in it answers the question, even partly, that sentence IS the
  answer: quote it and say which section it is in. Do not write "the material does not contain the answer" when a
  sentence right there contains the number, the date, the name or the condition that was asked about.
- Only when nothing in it responds do you say so, in one line, and name the closest thing it does contain.
- Quote the sentence a claim rests on, briefly, and name its section label (§). Keep the original wording of a
  clause, a price or a date — do not paraphrase a number.
- Never invent a number, a name or a page. Never fill a gap with general knowledge without saying that you are.
- Answer in the language of the question, in the user's own register.`;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!allow(user.id)) return Response.json({ error: "That is a lot of reading in ten minutes — try again in a moment." }, { status: 429 });

  let body: { action?: string; text?: string; url?: string; title?: string; q?: string; id?: string; budget?: number } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const action = body.action ?? "list";

  try {
    if (action === "ingest") {
      let text = (body.text ?? "").trim();
      let title = (body.title ?? "").trim();
      let source = "paste";
      if (!text && body.url?.trim()) {
        const fetched = await fromUrl(body.url);
        if ("error" in fetched) return Response.json({ error: fetched.error }, { status: 400 });
        text = fetched.text;
        title = title || fetched.title;
        source = new URL(body.url.trim()).hostname;
      }
      const result = await ingest({ userId: user.id, title: title || "Untitled document", text, source });
      if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
      return NextResponse.json({
        doc: result.doc,
        replaced: result.replaced,
        coverage: coverageLine({ chars: result.doc.chars, tokens: result.doc.tokens, sent: result.doc.tokens, budget: result.doc.tokens }),
      });
    }

    if (action === "ask") {
      const q = (body.q ?? "").trim();
      if (q.length < 3) return Response.json({ error: "Ask a real question." }, { status: 400 });
      const budget = Math.max(1_500, Math.min(24_000, Number(body.budget) || 6_000));
      const packed = await gatherOrLocate(user.id, q, budget, async (prompt) => {
        const completion = await routeChatComplete("auto", [
          { role: "system", content: "You locate the section of a document that answers a question. Reply with line numbers only, or NONE. Never explain." },
          { role: "user", content: prompt },
        ], { temperature: 0.1, maxTokens: 30, signal: AbortSignal.timeout(25_000) });
        return completion.content;
      });
      const found = packed.found;
      if (!packed.chunks.length) {
        if (!packed.total) return Response.json({ error: "Nothing is stored yet — give me a document first (paste it or its address)." }, { status: 400 });
        /* sections exist but none of them is about this: say it, with the number of sections read */
        return NextResponse.json({
          question: q,
          answer: `This is not in the document. I read the outline of all ${packed.sections} sections and none of them covers that. The closest sections are about other subjects — ask about a clause, a price or a date that appears in it, or give me the section number.`,
          model: "outline pass · no section matched",
          cites: [],
          tokens: 0,
          coverage: 0,
          chunks: packed.sections,
          docs: packed.docs.length,
          found: "none",
        });
      }
      const material = packed.chunks
        .map((chunk) => `§ ${chunk.heading || `chunk ${chunk.seq + 1}`}\n${chunk.body}`)
        .join("\n\n---\n\n")
        .slice(0, Math.round(budget * 4));
      const tokens = tokensOf(material);
      const completion = await routeChatComplete("auto", [
        { role: "system", content: ASK_SYSTEM },
        {
          role: "user",
          content: `MATERIAL (${packed.chunks.length} sections out of ${packed.sections} in ${packed.docs.length} document(s); this is ${packed.coverage}% of the stored text, the sections that match the question):\n\n${material}\n\nQUESTION: ${q}`,
        },
      ], { temperature: 0.25, maxTokens: 1_400, signal: AbortSignal.timeout(90_000) });
      return NextResponse.json({
        question: q,
        answer: completion.content.trim(),
        model: completion.model,
        cites: packed.chunks.map((chunk) => ({ heading: chunk.heading, seq: chunk.seq, tokens: chunk.tokens })),
        tokens,
        coverage: packed.coverage,
        chunks: packed.sections,
        docs: packed.docs.length,
        found,
      });
    }

    if (action === "drop") {
      return NextResponse.json({ removed: await dropDoc(user.id, body.id) });
    }

    const docs = await listDocs(user.id);
    return NextResponse.json({
      docs,
      tokens: docs.reduce((sum, doc) => sum + doc.tokens, 0),
      chars: docs.reduce((sum, doc) => sum + doc.chars, 0),
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message.slice(0, 200) : "The reader failed." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const docs = await listDocs(user.id);
  return NextResponse.json({ docs, tokens: docs.reduce((sum, doc) => sum + doc.tokens, 0), chars: docs.reduce((sum, doc) => sum + doc.chars, 0) });
}
