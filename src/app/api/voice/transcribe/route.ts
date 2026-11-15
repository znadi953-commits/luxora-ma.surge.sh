import { chargeRequest } from "@/billing/charge";
import { VoiceError } from "@/voice/errors";
import { transcribe, type SttModel } from "@/voice/stt";

/* Speech to text (Whisper on Groq). The page sends audio in pieces of about
   two minutes (16 kHz mono WAV), well under the 4.5 MB a request may carry. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BYTES = 4_400_000;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send the audio as form data." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob) || !file.size) return Response.json({ error: "No audio received." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "This piece of audio is too big (4 MB at most per piece)." }, { status: 413 });
  /* Priced per started minute: the page sends 16 kHz mono WAV (about 1.9 MB a minute). */
  const minutes = Math.max(1, Math.ceil(file.size / 1_920_000));
  const charge = await chargeRequest(request, [{ feature: "voice_listen", units: minutes }], `Transcription: ${minutes} min`);
  if (charge instanceof Response) return charge;
  try {
    const result = await transcribe({
      bytes: Buffer.from(await file.arrayBuffer()),
      name: file instanceof File && file.name ? file.name : "audio.wav",
      type: file.type,
      language: String(form.get("language") ?? ""),
      model: (String(form.get("model") ?? "fast") as SttModel) || "fast",
      task: form.get("task") === "translate" ? "translate" : "transcribe",
    });
    return Response.json(result, { headers: charge.headers });
  } catch (caught) {
    await charge.refund("transcription failed");
    const status = caught instanceof VoiceError ? caught.status : 500;
    return Response.json({ error: caught instanceof Error ? caught.message : String(caught) }, { status });
  }
}
