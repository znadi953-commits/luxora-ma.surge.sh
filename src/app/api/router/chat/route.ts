import { creatorMode, creatorSystemPrompt } from "@/router/creator";
import { routeChat } from "@/router/engine";
import { cleanMessages } from "@/router/messages";

/* Streaming chat for the /chat page (behind the studio password). Events are
   the router's own — route, fallback, reasoning, delta, done, error — one JSON
   object per SSE frame, so the page can show which provider answered.
   "mode" (auto / site / image / video) steers the creative answers. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { model?: unknown; messages?: unknown; temperature?: unknown; mode?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let messages;
  try {
    // the page's chat can also build sites and make images and videos (see creator.ts)
    messages = cleanMessages(body.messages, { addSystem: true, system: creatorSystemPrompt(creatorMode(body.mode)) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  const model = typeof body.model === "string" ? body.model : "auto";
  const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 2) : undefined;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        for await (const event of routeChat(model, messages, { temperature, signal: request.signal })) send(event);
      } catch (error) {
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
    },
  });
}
