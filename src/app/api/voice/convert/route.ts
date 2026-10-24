import { CONVERSIONS, convertTextVia, type Conversion } from "@/voice/convert";
import { VoiceError } from "@/voice/errors";

/* Darija Latin ⇄ Arabic letters and translations, by the router's free providers. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { text?: unknown; to?: unknown };
  const to = String(body.to ?? "") as Conversion;
  if (!(to in CONVERSIONS)) return Response.json({ error: "Unknown conversion." }, { status: 400 });
  try {
    return Response.json(await convertTextVia(String(body.text ?? ""), to));
  } catch (caught) {
    const status = caught instanceof VoiceError ? caught.status : 500;
    return Response.json({ error: caught instanceof Error ? caught.message : String(caught) }, { status });
  }
}
