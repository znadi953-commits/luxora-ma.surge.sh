import { deepaiStatus, deepaiProbe } from "@/generation/free/deepai";
import { openaiImageStatus } from "@/generation/free/openai-image";
import { ELEVEN_VOICES } from "@/voice/eleven-voices";
import { elevenAvailable } from "@/voice/eleven";
import { openaiTtsProbe } from "@/voice/openai-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* /api/keys — the state of every key this deployment holds, without the keys.
 *
 * The reason this exists: a key that authenticates is not a key that works. The OpenAI key on this
 * deployment lists 128 models and answers 429 `credit_balance_exhausted` on every paid call; the
 * DeepAI key is recognised and answers 402 "only available for Pro members". Both of those facts
 * used to live in a person's head (or in a log). Here they are a page can read: which key is
 * present, which voice/engine it powers, whether it is answering right now, and — in the provider's
 * own words — why not.
 *
 * No secret is ever returned: not the key, not a prefix, not a length. Only `configured: true` and
 * the provider's message, which is the part a person needs to fix it.
 */

let cached: { at: number; body: unknown } | null = null;
const TTL = 5 * 60_000;

export async function GET() {
  if (cached && Date.now() - cached.at < TTL) {
    return Response.json(cached.body, { headers: { "cache-control": "private, max-age=60" } });
  }

  const openaiPresent = Boolean((process.env.OPENAI_API_KEY ?? "").trim());
  const openaiVoice = openaiPresent ? await openaiTtsProbe() : { up: false, why: "ma kaynch OPENAI_API_KEY" };
  const openaiImage = openaiImageStatus();
  const eleven = elevenAvailable();
  const deepai = deepaiStatus().configured ? await deepaiProbe() : deepaiStatus();

  const body = {
    note: "Keys are never returned by this endpoint — only whether one is present and what the provider answered.",
    keys: [
      {
        id: "openai",
        label: "OpenAI",
        configured: openaiPresent,
        powers: ["text (gpt-5.x / gpt-4.1 / gpt-4o)", "images (gpt-image)", "speech (gpt-4o-mini-tts)", "transcription (whisper-1)"],
        up: Boolean(openaiPresent && openaiVoice.up),
        why: openaiVoice.why || openaiImage.why,
        fix: "platform.openai.com/settings/organization/billing — ajoutez du crédit, et la même clé fonctionnera sans changer une ligne de code",
      },
      {
        id: "elevenlabs",
        label: "ElevenLabs",
        configured: Boolean((process.env.ELEVENLABS_API_KEY ?? "").trim()),
        powers: [`voices (${ELEVEN_VOICES.length})`, "studio quality for English / French / Spanish"],
        up: eleven.up,
        why: eleven.up ? "la clé fonctionne · 10 000 caractères par mois sur le plan gratuit" : eleven.why,
        fix: "elevenlabs.io — le plan gratuit donne 10 000 caractères par mois ; une fois épuisé, l’échelle passe à Edge sans s’arrêter",
      },
      {
        id: "deepai",
        label: "DeepAI",
        configured: deepai.configured,
        powers: ["images (text2img)", "colourisation", "super-resolution"],
        up: deepai.up,
        why: deepai.why,
        fix: "deepai.org/dashboard — la clé est reconnue mais le compte n’est pas Pro : chaque appel renvoie 402",
      },
    ],
    engines: {
      voiceLadder: "eleven → openai → edge → gemini → keyless → device",
      images: "openai → deepai(Pro only) → gemini → cloudflare → flux → pollinations",
      chat: "Auto stays free; OpenAI is chosen by name: openai/gpt-5.4",
    },
  };

  cached = { at: Date.now(), body };
  return Response.json(body, { headers: { "cache-control": "private, max-age=60" } });
}
