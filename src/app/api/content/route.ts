import { AGENTS, TOTAL_PIECES, contentMarkdown, runContentEngine, type ContentEvent, type Piece, type RunInput } from "@/content/engine";
import { readJson } from "@/auth/respond";

/* /api/content — the six rooms, over HTTP.
 *
 *   POST { idea, audience?, brand?, language?, dry? }  → an NDJSON stream, one event per line
 *   GET  ?dry=1&idea=…                                  → the same stream, without calling a model
 *
 * The stream is the contract: the page draws the six rooms from these events, so what the client
 * sees is what the engine produced — there is no second, prettier version of the run anywhere.
 *
 *   {type:"meta", pieces}                        how many pieces this run owes
 *   {type:"agent_start", agent, label}
 *   {type:"piece", piece}                        the actual text, as it is finished
 *   {type:"grade", grade}                        the checker's verdict on that piece
 *   {type:"agent_end", agent, ms, pieces}
 *   {type:"warn", text}                          an honest note (a room failed, a render needs a GPU)
 *   {type:"done", ms, pieces, passed}
 *   {type:"doc", markdown}                       everything above, as one document to keep
 *
 * Money: the models are our free chain, so a run costs nothing — but the function has a ceiling, so
 * a live run is capped (one at a time per address, six an hour) rather than left to run away.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_IDEA = 400;
const MAX_EXTRA = 160;

/* Runs are not stored: this map is the whole memory of the route, and it dies with the instance.
   That is the honest thing to say about it — it stops one visitor from hammering the free models,
   it is not an account system. */
const RECENT = new Map<string, number[]>();
const COOLDOWN_MS = 8_000;
const PER_HOUR = 12;

function allow(key: string): { ok: boolean; retryIn?: number; reason?: string } {
  const now = Date.now();
  const seen = (RECENT.get(key) ?? []).filter((at) => now - at < 3_600_000);
  const last = seen[seen.length - 1];
  if (last && now - last < COOLDOWN_MS) return { ok: false, retryIn: Math.ceil((COOLDOWN_MS - (now - last)) / 1000), reason: "one run at a time — this is a real model call, not a spinner" };
  if (seen.length >= PER_HOUR) return { ok: false, retryIn: 600, reason: `${PER_HOUR} live runs an hour from one address, so the free models stay free for everybody` };
  seen.push(now);
  RECENT.set(key, seen);
  if (RECENT.size > 2_000) RECENT.clear();
  return { ok: true };
}

function client(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

function trim(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function read(input: Record<string, unknown>, dry: boolean): RunInput | string {
  const idea = trim(input.idea, MAX_IDEA);
  if (idea.length < 6) return "Write the idea first — one sentence is enough (at least 6 characters).";
  const language = input.language === "en" || input.language === "ar" ? input.language : "fr";
  return {
    idea,
    audience: trim(input.audience, MAX_EXTRA) || undefined,
    brand: trim(input.brand, MAX_EXTRA) || undefined,
    language,
    dry,
  };
}

function stream(input: RunInput): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ContentEvent | { type: "doc"; markdown: string }) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const pieces: Piece[] = [];
      try {
        for await (const event of runContentEngine(input)) {
          if (event.type === "piece") pieces.push(event.piece);
          send(event);
        }
        send({ type: "doc", markdown: contentMarkdown(input.idea, pieces, input) });
      } catch (error) {
        send({
          type: "warn",
          text: `the run stopped: ${error instanceof Error ? error.message.slice(0, 160) : "unknown error"}`,
        });
        if (pieces.length) send({ type: "doc", markdown: contentMarkdown(input.idea, pieces, input) });
      }
      controller.close();
    },
    cancel() {
      /* the reader walked away — the generator stops with the stream */
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const raw = await readJson(request);
  const wantDry = raw.dry === true;
  const parsed = read(raw, wantDry);
  if (typeof parsed === "string") return Response.json({ ok: false, error: parsed }, { status: 400 });
  if (!wantDry) {
    const gate = allow(client(request));
    if (!gate.ok) return Response.json({ ok: false, error: gate.reason, retryIn: gate.retryIn }, { status: 429, headers: { "retry-after": String(gate.retryIn ?? 10) } });
  }
  return stream(parsed);
}

/** The dry run is public and free: no model, no network, the same shape — so the page and the tests
 *  have something real to draw even when every free model is busy. */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const parsed = read({ idea: url.searchParams.get("idea") ?? "a bakery that opens at four in the morning", audience: url.searchParams.get("audience") ?? "", language: url.searchParams.get("language") ?? "" }, true);
  if (typeof parsed === "string") return Response.json({ ok: false, error: parsed }, { status: 400 });
  return stream(parsed);
}

/** What the page reads before anything runs: the six rooms and the promise they make. */
export async function HEAD(): Promise<Response> {
  return new Response(null, {
    headers: {
      "x-content-rooms": AGENTS.map((agent) => agent.id).join(","),
      "x-content-pieces": String(TOTAL_PIECES),
    },
  });
}
