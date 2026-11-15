import { VoiceError } from "@/voice/errors";
import { CHARACTERS, character, shape, toPcm16 } from "@/voice/shape";
import { pcmToWav, parseWav } from "@/voice/wav";

export const runtime = "nodejs";

/* /api/voice/shape — the voice changer, as arithmetic.
 *
 *   POST /api/voice/shape?preset=ghar9   body: a WAV (mono or stereo, 16-bit)
 *   GET  /api/voice/shape                → the characters, and what each one does
 *
 * Nothing leaves the server and nothing is stored: the body is read, shaped, and answered. The
 * presets are the ones in src/voice/shape.ts — deep, child, radio, whisper, monster, robot,
 * telephone — and every one of them is a pitch, a tone and a little noise, not a model.
 *
 * The limit is 12 MB (about two minutes of 24 kHz mono, or thirty seconds of CD stereo), because a
 * free function has a body limit and a bigger one would fail in a way that looks like a bug.
 */

const MAX_BYTES = 12 * 1024 * 1024;

export async function GET() {
  return Response.json({
    characters: CHARACTERS,
    post: "POST a 16-bit WAV in the body, with ?preset=<id>",
    limit: "12 MB",
  });
}

export async function POST(request: Request) {
  try {
    return await shapeOnce(request);
  } catch (error) {
    /* a file we cannot read is the caller's mistake, not a server fault: say which and why */
    const status = error instanceof VoiceError ? error.status : 500;
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status, headers: { "x-zin-shape": "none" } },
    );
  }
}

async function shapeOnce(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const chosen = character(url.searchParams.get("preset"));
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared && declared > MAX_BYTES) throw new VoiceError(413, "L-file kbir: 12 MB l-fo9.");

  let body: Buffer;
  try {
    body = Buffer.from(await request.arrayBuffer());
  } catch {
    throw new VoiceError(400, "Ma qritch l-file.");
  }
  if (!body.length) throw new VoiceError(400, "Sift WAV f l-body.");
  if (body.length > MAX_BYTES) throw new VoiceError(413, "L-file kbir: 12 MB l-fo9.");

  const wav = parseWav(body);
  if (!wav) throw new VoiceError(400, "That is not a WAV file (RIFF/WAVE 16-bit is required).");
  if (wav.bits !== 16) throw new VoiceError(400, `Khas 16-bit, hada ${wav.bits}-bit.`);

  /* stereo is folded to mono: the shaper is about the voice, and a voice is one signal */
  const mono = new Float32Array(Math.floor(wav.data.length / (2 * wav.channels)));
  for (let i = 0; i < mono.length; i++) {
    let sum = 0;
    for (let channel = 0; channel < wav.channels; channel++) {
      sum += wav.data.readInt16LE((i * wav.channels + channel) * 2);
    }
    mono[i] = sum / wav.channels / 32768;
  }

  const shaped = shape(mono, wav.sampleRate, chosen);
  const out = pcmToWav({ sampleRate: wav.sampleRate, channels: 1, bits: 16 }, toPcm16(shaped));

  return new Response(new Uint8Array(out), {
    status: 200,
    headers: {
      "content-type": "audio/wav",
      "content-length": String(out.length),
      "cache-control": "no-store",
      "x-zin-shape": chosen.id,
      "x-zin-shape-semitones": String(chosen.semitones),
      "x-zin-shape-seconds": String(Number((shaped.length / wav.sampleRate).toFixed(3))),
      "content-disposition": `inline; filename="zin-${chosen.id}.wav"`,
    },
  });
}
