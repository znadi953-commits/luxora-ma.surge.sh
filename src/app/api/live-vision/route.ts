import { unauthorized, userFromRequest } from "@/auth/current";
import { loadConfig, resolveKey } from "@/router/config";

/* Zin Live — «شوف شاشتي»: the agent looks at ONE sampled frame and says what it sees.
 * Direct Gemini multimodal call (same free key as the studio's voices). Sign-in required,
 * rate-limited per account: capturing a screen is sensitive, sampling is every few seconds,
 * and nothing is stored — the frame lives only for the request.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 3_200_000;
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const LIMIT = 20;

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [id, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(id);
  return true;
}

const MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-3.5-flash"];

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (!allow(user.id)) return Response.json({ error: "Too many screen checks — wait a few minutes." }, { status: 429 });

  let body: { image?: unknown; question?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON: { image: dataURL, question? }" }, { status: 400 });
  }
  const image = typeof body.image === "string" ? body.image : "";
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(image);
  if (!match) return Response.json({ error: "image must be a base64 data URL (JPEG or PNG)." }, { status: 400 });
  const bytes = Math.floor((match[2]!.length * 3) / 4);
  if (bytes > MAX_IMAGE_BYTES) return Response.json({ error: "Frame too heavy — under 3 MB." }, { status: 413 });
  const mimeType = match[1]!;
  const data = match[2]!;
  const question =
    typeof body.question === "string" && body.question.trim()
      ? body.question.trim().slice(0, 300)
      : "Décris en français, en une phrase, ce que montre exactement cette capture d'écran — sans inventer, sans commentaire sur la confidentialité.";

  const config = await loadConfig();
  const { key } = resolveKey(config, "gemini");
  if (!key) return Response.json({ error: "Le router n’a pas de clé Gemini — ajoute-en une (aistudio.google.com/apikey)." }, { status: 400 });

  for (const model of MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: question }, { inlineData: { mimeType, data } }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 180 },
        }),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
      if (!res.ok) continue;
      const parsed = (await res.json().catch(() => null)) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      } | null;
      const description = (parsed?.candidates?.[0]?.content?.parts ?? [])
        .filter((part) => part.thought !== true && typeof part.text === "string")
        .map((part) => part.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (description) return Response.json({ description, model });
    } catch {
      continue;
    }
  }
  return Response.json({ error: "Gemini n’a pas su lire la frame — réessaie." }, { status: 502 });
}
