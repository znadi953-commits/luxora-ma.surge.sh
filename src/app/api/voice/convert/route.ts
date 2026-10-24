import { chargeRequest } from "@/billing/charge";
import { CONVERSIONS, convertTextVia, type Conversion } from "@/voice/convert";
import { VoiceError } from "@/voice/errors";

/* Darija Latin ⇄ Arabic letters and translations, by the router's free providers. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { text?: unknown; to?: unknown };
  const to = String(body.to ?? "") as Conversion;
  if (!(to in CONVERSIONS)) return Response.json({ error: "Unknown conversion." }, { status: 400 });
  const text = String(body.text ?? "");
  if (!text.trim()) return Response.json({ error: "Write the text first." }, { status: 400 });
  const charge = await chargeRequest(request, [{ feature: "voice_convert", units: Math.max(1, Math.ceil(text.length / 4000)) }], `Text conversion: ${to}`);
  if (charge instanceof Response) return charge;
  try {
    return Response.json(await convertTextVia(text, to), { headers: charge.headers });
  } catch (caught) {
    await charge.refund("conversion failed");
    const status = caught instanceof VoiceError ? caught.status : 500;
    return Response.json({ error: caught instanceof Error ? caught.message : String(caught) }, { status });
  }
}
