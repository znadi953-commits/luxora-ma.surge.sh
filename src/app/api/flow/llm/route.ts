import { chargeRequest } from "@/billing/charge";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* One LLM step of a workflow (/flow): a system prompt and a user prompt, answered by the
   free AI Router (Auto or a chosen model). Signed-in users; one workflow step's tokens. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { model?: unknown; system?: unknown; prompt?: unknown; temperature?: unknown };
  const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 60_000) : "";
  if (!prompt.trim()) return Response.json({ error: "The prompt is empty — fill it or check the variables it uses." }, { status: 400 });
  const system = typeof body.system === "string" ? body.system.trim().slice(0, 8_000) : "";
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : "auto";
  const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 2) : undefined;
  const messages: ChatMessage[] = [...(system ? [{ role: "system" as const, content: system }] : []), { role: "user", content: prompt }];
  const charge = await chargeRequest(request, [{ feature: "flow_step" }], "Workflow AI step");
  if (charge instanceof Response) return charge;
  try {
    const answer = await routeChatComplete(model, messages, { temperature, signal: request.signal });
    return Response.json({ text: answer.content.trim(), provider: answer.provider, model: answer.model, ms: answer.ms }, { headers: charge.headers });
  } catch (error) {
    await charge.refund("workflow step failed");
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
