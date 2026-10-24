import { chargeRequest } from "@/billing/charge";
import type { Feature } from "@/billing/catalog";
import { chatSystemPrompt, cleanAssistant, creatorMode } from "@/router/creator";
import { routeChat, type ChatMessage } from "@/router/engine";
import { cleanMessages } from "@/router/messages";
import { gatherWeb, linksIn } from "@/router/web";

/* Streaming chat for the /chat page (signed-in users; tokens are charged per message, plus a
   website's price when the answer builds or updates a page, refunded when nothing came back). Events are
   the router's own — route, fallback, reasoning, delta, done, error, notice —
   plus status (what is happening before the answer) and sources (the web
   pages the answer may cite), one JSON object per SSE frame.
   "mode" (auto / site / image / video / film) steers the creative answers,
   "assistant" carries a custom assistant's instructions, "web" turns on the
   news + Wikipedia search, and user turns may carry pictures. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { model?: unknown; messages?: unknown; temperature?: unknown; mode?: unknown; assistant?: unknown; web?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let messages: ChatMessage[];
  try {
    // the page's chat can also build sites and make images, videos and diagrams (see creator.ts)
    messages = cleanMessages(body.messages, {
      addSystem: true,
      system: chatSystemPrompt(creatorMode(body.mode), cleanAssistant(body.assistant)),
      keepImages: true,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  const model = typeof body.model === "string" ? body.model : "auto";
  const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 2) : undefined;
  const search = body.web === true;
  const lastTurn = [...messages].reverse().find((message) => message.role === "user");
  const lastUser = lastTurn?.content ?? "";
  const links = linksIn(lastUser);
  const mode = creatorMode(body.mode);

  /* Price: a message (or a website in Site mode, a film in Film mode — both priced as a site)
     + web search + pictures. */
  const builds = mode === "site" || mode === "film";
  const parts: { feature: Feature }[] = [{ feature: builds ? "site" : "chat" }];
  if (search) parts.push({ feature: "chat_web" });
  if (lastTurn?.images?.length) parts.push({ feature: "chat_picture" });
  const title = lastUser.replace(/\[Attached file:[\s\S]*$/, "").trim().slice(0, 80);
  const charge = await chargeRequest(request, parts, mode === "film" ? `Film: ${title}` : mode === "site" ? `Website: ${title}` : `Chat: ${title}`);
  if (charge instanceof Response) return charge;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        if (search || links.length) {
          send({ type: "status", text: search ? "Searching the web…" : links.length > 1 ? "Reading the links…" : "Reading the link…" });
          const web = await gatherWeb(messages, { search, signal: request.signal });
          if (web.sources.length || web.query) send({ type: "sources", query: web.query ?? "", items: web.sources });
          if (web.context && messages[0]?.role === "system") {
            messages = [{ ...messages[0], content: `${messages[0].content}\n\n${web.context}` }, ...messages.slice(1)];
          }
        }
        let answer = "";
        let failed = false;
        for await (const event of routeChat(model, messages, { temperature, signal: request.signal })) {
          if (event.type === "delta") answer += event.text;
          if (event.type === "error") failed = true;
          send(event);
        }
        if (!answer.trim() && (failed || request.signal.aborted)) {
          await charge.refund("no answer");
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance + charge.amount });
        } else if (!builds && /```html/i.test(answer)) {
          const balance = await charge.extra("site", 1, `Website: ${title}`);
          if (balance !== null) send({ type: "tokens", balance });
        } else if (charge.balance !== null) {
          send({ type: "tokens", balance: charge.balance });
        }
      } catch (error) {
        await charge.refund("error");
        send({ type: "error", error: error instanceof Error ? error.message : String(error) });
      } finally {
        try {
          controller.close();
        } catch {
          /* client already gone */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      ...charge.headers,
    },
  });
}
