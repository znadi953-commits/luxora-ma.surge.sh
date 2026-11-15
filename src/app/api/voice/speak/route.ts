import { put } from "@vercel/blob";

import { chargeRequest } from "@/billing/charge";
import { blobToken } from "@/generation/free/results";
import { convertText } from "@/voice/convert";
import { arabiziIfDarija, voiceFor } from "@/voice/language";
import { VoiceError } from "@/voice/errors";
import { speakOmni } from "@/voice/omnivoice";
import { speakGemini } from "@/voice/tts-gemini";

/* Text to speech. engine "gemini": 30 ready voices (Gemini TTS, free tier);
   engine "omnivoice": design a voice or clone one from a recording
   (VoiceStudio's OmniVoice on the free Hugging Face GPU). Answers with the WAV. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_REFERENCE_BYTES = 3_000_000;
/* Vercel answers at most 4.5 MB per response: longer audio (a few minutes of
   speech) goes through Blob storage and the page fetches it from there. */
const MAX_INLINE_BYTES = 4_000_000;

type SpeakBody = {
  engine?: unknown;
  text?: unknown;
  voice?: unknown;
  /** rewrite Darija typed in Latin letters into Arabic letters first (read far better) */
  arabize?: unknown;
  /** the language to sound like: darija | arabic | english | french | spanish (detected if absent) */
  lang?: unknown;
  mode?: unknown;
  language?: unknown;
  speed?: unknown;
  gender?: unknown;
  age?: unknown;
  pitch?: unknown;
  whisper?: unknown;
  /** data: URL of the voice to clone */
  reference?: unknown;
  referenceText?: unknown;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as SpeakBody;
  let text = String(body.text ?? "").trim();
  if (!text) return Response.json({ error: "Write the text to read first." }, { status: 400 });
  /* Voice-over is priced per 1,000 characters (started). */
  const charge = await chargeRequest(request, [{ feature: "voice_speak", units: Math.max(1, Math.ceil(text.length / 1000)) }], `Voice-over: ${text.slice(0, 60)}`);
  if (charge instanceof Response) return charge;
  try {
    /* Which voice, in which language. The pick follows the text (or the `lang` the page sends),
       so a person answered in English is read by an English voice, not by a Moroccan one reading
       English letters. */
    const pick = voiceFor(text, typeof body.lang === "string" ? body.lang : undefined);
    let spoken = "";
    if (body.arabize === true && /[A-Za-z]/.test(text)) {
      /* the old route: a model rewrites the Darija in Arabic letters (~13 s). */
      spoken = await convertText(text, "arabic");
      text = spoken;
    } else if (pick.language === "darija") {
      /* the fast route: our own table, in milliseconds, so the engine pronounces Arabic */
      const fast = arabiziIfDarija(text);
      if (fast.changed) {
        spoken = fast.text;
        text = fast.text;
      }
    }
    let audio: Buffer;
    if (body.engine === "omnivoice") {
      const reference = parseDataUrl(body.reference);
      audio = await speakOmni({
        mode: body.mode === "clone" ? "clone" : "design",
        text,
        language: String(body.language ?? "darija"),
        speed: Number(body.speed) || 1,
        gender: typeof body.gender === "string" ? body.gender : undefined,
        age: typeof body.age === "string" ? body.age : undefined,
        pitch: typeof body.pitch === "string" ? body.pitch : undefined,
        whisper: body.whisper === true,
        reference,
        referenceText: typeof body.referenceText === "string" ? body.referenceText : undefined,
      });
    } else {
      /* an explicit voice wins; otherwise the one this language deserves */
      audio = await speakGemini(text, String(body.voice ?? pick.gemini));
    }
    if (audio.length > MAX_INLINE_BYTES && (blobToken() || process.env.BLOB_STORE_ID?.trim())) {
      const token = blobToken();
      const blob = await put(`voice/${crypto.randomUUID()}.wav`, audio, {
        access: "public",
        ...(token ? { token } : {}),
        contentType: "audio/wav",
        addRandomSuffix: false,
      });
      return Response.json({ url: blob.url, ...(spoken ? { spoken } : {}), language: pick.language, voice: String(body.voice ?? pick.gemini) }, { headers: charge.headers });
    }
    return new Response(new Uint8Array(audio), {
      headers: {
        "content-type": "audio/wav",
        "cache-control": "no-store",
        ...charge.headers,
        ...(spoken ? { "x-spoken-text": encodeURIComponent(spoken.slice(0, 600)) } : {}),
        "x-voice-language": pick.language,
        "x-voice": String(body.voice ?? pick.gemini),
      },
    });
  } catch (caught) {
    await charge.refund("voice-over failed");
    const status = caught instanceof VoiceError ? caught.status : 500;
    return Response.json({ error: caught instanceof Error ? caught.message : String(caught) }, { status });
  }
}

function parseDataUrl(value: unknown): { bytes: Buffer; type: string } | undefined {
  if (typeof value !== "string" || !value.startsWith("data:")) return undefined;
  const match = /^data:([^;,]+)?(?:;[^,]*)?;base64,(.*)$/s.exec(value);
  if (!match) throw new VoiceError(400, "The voice recording could not be read.");
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > MAX_REFERENCE_BYTES) throw new VoiceError(413, "The voice recording is too big — 20 seconds is plenty.");
  return { bytes, type: match[1] || "audio/wav" };
}
