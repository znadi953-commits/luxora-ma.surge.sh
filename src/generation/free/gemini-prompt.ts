import https from "node:https";

/* Optional prompt helper for the free image model: when GEMINI_API_KEY is set,
   "Enhance prompt" asks a Gemini text model (free tier) to turn the idea —
   written in Darija, Arabic, French or English — into one detailed English
   prompt. Any failure falls back to the original words; a generation never
   fails because of this step. Server-only module. */

const MODEL = process.env.GEMINI_PROMPT_MODEL?.trim() || "gemini-3.5-flash-lite";
/* Each Gemini model has its own free quota and its busy hours (503 "high demand"): when one
   cannot answer, the next tested free one rewrites the prompt. */
const MODELS = [...new Set([MODEL, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3-flash-preview"])];
const TIMEOUT_MS = 20_000;

const LANGUAGES =
  "The idea may be written in Moroccan Darija (Arabic or Latin letters), Arabic, French or English. ";
const RULES =
  "Keep every detail the user asked for and do not add text or logos. " +
  "Reply with the prompt only: no quotes, no explanations.";
const INSTRUCTIONS = {
  image:
    "You turn image ideas into prompts for a text-to-image model. " + LANGUAGES +
    "Reply with ONE detailed English prompt of at most 60 words describing the subject, setting, " +
    "lighting, composition and style. " + RULES,
  video:
    "You turn video ideas into prompts for a text-to-video model that makes clips of a few seconds. " +
    LANGUAGES +
    "Reply with ONE detailed English prompt of at most 70 words describing the subject, what moves " +
    "and how, the camera movement, the setting, the lighting and the style. " + RULES,
  /* LTX-2 and MiniMax H3 make the soundtrack together with the picture */
  sound:
    "You turn video ideas into prompts for a model that makes a clip of a few seconds together with its own " +
    "soundtrack. " + LANGUAGES +
    "Reply with ONE English prompt of at most 90 words: the shot, the subject and what moves, the camera, the " +
    "setting, the lighting and the style, then what we hear — ambience, sound effects, music. When someone " +
    "speaks, write their exact short line in double quotes, kept in the language the user wrote it in. " + RULES,
} as const;

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export async function enhanceWithGemini(
  prompt: string,
  kind: keyof typeof INSTRUCTIONS = "image",
): Promise<string> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return prompt;
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: INSTRUCTIONS[kind] }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 300 },
  });
  const started = Date.now();
  for (const model of MODELS) {
    // a generation should not wait long for its prompt: the original words are fine too
    if (Date.now() - started > 25_000) break;
    const text = await enhanceWith(model, key, payload);
    if (text === "retry") continue;
    return text ?? prompt;
  }
  return prompt;
}

/** The rewritten prompt, null when this answer is unusable, or "retry" when another model may answer. */
async function enhanceWith(model: string, key: string, payload: string): Promise<string | null | "retry"> {
  try {
    const { status, body } = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      key,
      payload,
    );
    if (status !== 200) {
      console.warn("[free] gemini prompt helper failed", { model, status, body: body.slice(0, 300) });
      return status === 429 || status === 404 || status >= 500 ? "retry" : null;
    }
    const parsed = JSON.parse(body) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
    };
    const text = (parsed.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => part.thought !== true && typeof part.text === "string")
      .map((part) => part.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .replace(/^["'“”]+|["'“”]+$/g, "")
      .trim();
    return text ? text.slice(0, 1500) : null;
  } catch (caught) {
    console.warn("[free] gemini prompt helper error", model, caught instanceof Error ? caught.message : caught);
    return "retry";
  }
}

function post(url: string, key: string, payload: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(payload),
          "x-goog-api-key": key,
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
        );
        response.on("error", reject);
      },
    );
    request.setTimeout(TIMEOUT_MS, () => request.destroy(new Error("gemini timed out")));
    request.on("error", reject);
    request.end(payload);
  });
}
