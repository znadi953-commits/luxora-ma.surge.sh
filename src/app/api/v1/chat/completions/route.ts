import { RouteError, routeChat, type RouterEvent } from "@/router/engine";
import { cleanMessages } from "@/router/messages";
import { authorize, CORS_HEADERS, openAiError, preflight } from "@/router/public-api";

/* OpenAI-compatible chat completions — point any OpenAI client at
   <site>/api/v1 with a key from the Router dashboard. Model "auto" walks the
   Auto chain; "provider/model" (e.g. groq/llama-3.3-70b-versatile) pins one.
   Text only: tools and images in the request are ignored. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export function OPTIONS() {
  return preflight();
}

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;

  let body: { model?: unknown; messages?: unknown; stream?: unknown; temperature?: unknown; max_tokens?: unknown; max_completion_tokens?: unknown };
  try {
    body = await request.json();
  } catch {
    return openAiError(400, "Invalid JSON body.");
  }
  let messages;
  try {
    messages = cleanMessages(body.messages);
  } catch (error) {
    return openAiError(400, error instanceof Error ? error.message : "Invalid messages.");
  }
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : "auto";
  const maxTokens = Number(body.max_completion_tokens ?? body.max_tokens) || undefined;
  const options = {
    temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    maxTokens,
    signal: request.signal,
  };

  const id = `chatcmpl-${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
  const created = Math.floor(Date.now() / 1000);
  const events = routeChat(model, messages, options)[Symbol.asyncIterator]();

  /* Hold the response until the first words (or a final failure) so a failed
     chain comes back as a proper HTTP error instead of a broken stream. */
  let first: RouterEvent | undefined;
  let answeredBy = model;
  let reasoning = "";
  for (;;) {
    const next = await events.next();
    if (next.done) break;
    const event = next.value;
    if (event.type === "route") answeredBy = `${event.provider}/${event.model}`;
    else if (event.type === "fallback") reasoning = "";
    else if (event.type === "reasoning") reasoning += event.text;
    else if (event.type === "notice") continue;
    else {
      first = event;
      break;
    }
  }
  if (!first) return openAiError(499, "Request cancelled.");
  if (first.type === "error") {
    const status = /unknown model|not connected|pick a model/i.test(first.error) ? 400 : 502;
    return openAiError(status, first.error, status === 400 ? "invalid_request_error" : "upstream_error");
  }

  if (body.stream !== true) {
    let content = first.type === "delta" ? first.text : "";
    let failure = "";
    for (;;) {
      const next = await events.next();
      if (next.done) break;
      const event = next.value;
      if (event.type === "delta") content += event.text;
      else if (event.type === "reasoning") reasoning += event.text;
      else if (event.type === "error") failure = event.error;
    }
    if (failure && !content) return openAiError(502, failure, "upstream_error");
    return Response.json(
      {
        id,
        object: "chat.completion",
        created,
        model: answeredBy,
        choices: [
          {
            index: 0,
            message: { role: "assistant", content, ...(reasoning ? { reasoning_content: reasoning } : {}) },
            finish_reason: failure ? "length" : "stop",
          },
        ],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
      { headers: CORS_HEADERS },
    );
  }

  const encoder = new TextEncoder();
  const chunk = (delta: Record<string, unknown>, finish: string | null = null) =>
    encoder.encode(
      `data: ${JSON.stringify({ id, object: "chat.completion.chunk", created, model: answeredBy, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`,
    );
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(chunk({ role: "assistant", content: "" }));
        if (reasoning) controller.enqueue(chunk({ reasoning_content: reasoning }));
        if (first.type === "delta") controller.enqueue(chunk({ content: first.text }));
        for (;;) {
          const next = await events.next();
          if (next.done) break;
          const event = next.value;
          if (event.type === "delta") controller.enqueue(chunk({ content: event.text }));
          else if (event.type === "reasoning") controller.enqueue(chunk({ reasoning_content: event.text }));
          else if (event.type === "error")
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: { message: event.error, type: "upstream_error" } })}\n\n`));
        }
        controller.enqueue(chunk({}, "stop"));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      } catch (error) {
        if (!(error instanceof RouteError)) console.warn("[router] stream failed", error);
      } finally {
        try {
          controller.close();
        } catch {
          /* client gone */
        }
      }
    },
  });
  return new Response(stream, {
    headers: { ...CORS_HEADERS, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
}
