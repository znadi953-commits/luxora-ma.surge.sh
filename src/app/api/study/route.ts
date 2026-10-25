import { chargeRequest } from "@/billing/charge";
import { buildVault } from "@/study/vault";

/* /api/study — a link or pasted text becomes a study vault (map, notes, traps, glossary) and a
   quiz whose answers are tracked per concept in the page. Two model calls: one chat message's
   tokens, refunded when nothing usable comes back. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const url = typeof body.url === "string" ? body.url.trim().slice(0, 500) : "";
  const text = typeof body.text === "string" ? body.text.slice(0, 30_000) : "";
  if (!url && text.trim().length < 200) return Response.json({ error: "Give a link, or paste a few paragraphs." }, { status: 400 });
  const charge = await chargeRequest(request, [{ feature: "chat" }], "Study vault");
  if (charge instanceof Response) return charge;
  try {
    const vault = await buildVault({
      url,
      text,
      title: typeof body.title === "string" ? body.title : undefined,
      language: typeof body.language === "string" ? body.language : undefined,
      signal: request.signal,
    });
    if (!vault.ok) {
      await charge.refund("no vault");
      return Response.json({ error: vault.error }, { status: 502 });
    }
    return Response.json(vault, { headers: charge.headers });
  } catch (error) {
    await charge.refund("error");
    return Response.json({ error: error instanceof Error ? error.message : "The vault failed." }, { status: 502 });
  }
}
