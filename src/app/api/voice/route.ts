import { isConnected, loadConfig } from "@/router/config";
import { GEMINI_VOICES, MAX_GEMINI_CHARS } from "@/voice/tts-gemini";
import { MAX_OMNI_CHARS, OMNI_LANGUAGES } from "@/voice/omnivoice";

/* What the /voice page can offer: which free engines are ready, and their voices. */

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await loadConfig();
  return Response.json({
    whisper: isConnected(config, "groq"),
    gemini: isConnected(config, "gemini"),
    voices: GEMINI_VOICES,
    omniLanguages: OMNI_LANGUAGES.map(({ id, label }) => ({ id, label })),
    limits: { geminiChars: MAX_GEMINI_CHARS, omniChars: MAX_OMNI_CHARS },
  });
}
