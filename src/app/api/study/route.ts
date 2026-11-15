import { chargeRequest } from "@/billing/charge";
import { buildVault } from "@/study/vault";
import { currentDeviceId, recordAsset } from "@/gallery";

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
    /* awaited, not fired and forgotten: when a serverless response returns the instance can freeze
       before an un-awaited insert lands, and the library stays empty for a deck that was really
       made. The T91 audit found this by asking for a class and then looking for it in the year. */
    await recordAsset({
      deviceId: await currentDeviceId(),
      kind: "vault",
      title: vault.title,
      url: vault.source.url ?? "",
      meta: { text: vault.markdown.slice(0, 9000), areas: vault.areas.length, questions: vault.questions.length, source: vault.source.label },
    });
    return Response.json(vault, { headers: charge.headers });
  } catch (error) {
    await charge.refund("error");
    return Response.json({ error: error instanceof Error ? error.message : "The vault failed." }, { status: 502 });
  }
}
