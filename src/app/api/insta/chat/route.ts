import { chargeRequest } from "@/billing/charge";
import { cleanVoice, instaSystemPrompt } from "@/insta/prompt";
import { LANGUAGES, getSkill, type LanguageId } from "@/insta/skills";
import { routeChat } from "@/router/engine";
import { cleanMessages } from "@/router/messages";

/* Streaming answers for the Insta page (signed-in users, one chat message's tokens): one
   skill of instagram-agent-skill as the system prompt, through the AI Router
   (Auto chain, free providers first). Same SSE events as /api/router/chat. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { skill?: unknown; language?: unknown; voice?: unknown; messages?: unknown; extra?: unknown; model?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const skill = getSkill(body.skill);
  if (!skill) return Response.json({ error: "Pick a tool first" }, { status: 400 });
  const language = (LANGUAGES.some((entry) => entry.id === body.language) ? body.language : "auto") as LanguageId;
  const extra = typeof body.extra === "string" ? body.extra.slice(0, 4000) : undefined;
  let messages;
  try {
    /* the client never sends its own system prompt here */
    const turns = Array.isArray(body.messages)
      ? body.messages.filter((message) => (message as { role?: unknown })?.role !== "system" && (message as { role?: unknown })?.role !== "developer")
      : body.messages;
    messages = cleanMessages(turns, { addSystem: true, system: instaSystemPrompt(skill.id, language, cleanVoice(body.voice), extra) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  const model = typeof body.model === "string" && body.model ? body.model : "auto";
  const charge = await chargeRequest(request, [{ feature: "chat" }], `Instagram: ${skill.id}`);
  if (charge instanceof Response) return charge;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        let answer = "";
        let failed = false;
        for await (const event of routeChat(model, messages, { temperature: 0.8, signal: request.signal })) {
          if (event.type === "delta") answer += event.text;
          if (event.type === "error") failed = true;
          send(event);
        }
        if (!answer.trim() && (failed || request.signal.aborted)) await charge.refund("no answer");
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
