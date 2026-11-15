import { arabiziIfDarija, voiceFor } from "@/voice/language";

/* What the face is about to say, in the words the engine will receive — no audio, no key, no
 * quota. The voice itself is a free tier with a small daily allowance; this route exists so the
 * text can be checked (and shown to a person) when the allowance is spent.
 *
 *   POST { text, lang?, voice? }  →  { text, spoken, changed, language, voice }
 */

export const dynamic = "force-dynamic";

type Body = { text?: unknown; lang?: unknown; voice?: unknown };

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const text = String(body.text ?? "").trim();
  if (!text) return Response.json({ error: "Write the text to read first." }, { status: 400 });
  const pick = voiceFor(text, typeof body.lang === "string" ? body.lang : undefined);
  const spoken = pick.language === "darija" ? arabiziIfDarija(text) : { text, changed: false };
  return Response.json(
    {
      text: text.slice(0, 4000),
      spoken: spoken.text.slice(0, 4000),
      changed: spoken.changed,
      language: pick.language,
      voice: String(body.voice ?? pick.gemini),
    },
    { headers: { "cache-control": "no-store", "x-voice-language": pick.language } },
  );
}
