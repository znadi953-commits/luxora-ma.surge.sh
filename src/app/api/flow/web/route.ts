import { chargeRequest } from "@/billing/charge";
import { gatherWeb } from "@/router/web";

/* A web step of a workflow: read the pages a text links to, or search the latest news and
   Wikipedia (the same free search as the chat's 🌐 button). */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { mode?: unknown; input?: unknown };
  const input = typeof body.input === "string" ? body.input.trim().slice(0, 2_000) : "";
  if (!input) return Response.json({ error: "Nothing to read or search — the step's input is empty." }, { status: 400 });
  const search = body.mode === "search";
  if (!search && !/https?:\/\//i.test(input)) return Response.json({ error: "No link to read — give the step a text with a web address (https://…)." }, { status: 400 });
  const charge = await chargeRequest(request, [{ feature: "chat_web" }], search ? "Workflow web search" : "Workflow page reading");
  if (charge instanceof Response) return charge;
  try {
    const web = await gatherWeb([{ role: "user", content: input }], { search, signal: request.signal });
    const text = web.context.split("\n").slice(0, -1).join("\n").trim();
    if (!text) {
      await charge.refund("nothing found");
      return Response.json({ error: search ? "The search found nothing." : "The page could not be opened." }, { status: 502 });
    }
    return Response.json({ text, query: web.query ?? "", sources: web.sources }, { headers: charge.headers });
  } catch (error) {
    await charge.refund("web step failed");
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
