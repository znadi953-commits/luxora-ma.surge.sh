/* الغنى ديال openclaw فـ Telegram ديال Zin — ما شي Gateway، غير ما ينقصش من لوكيل المالك:
   صوت داخل (تسجيل → تحويل → نفس خط الأنابيب) + صور داخلة (vision) + صورة خارجة (السلسلة المجانية ديال الاستوديو). */

import { routeChatComplete } from "@/router/engine";

const GEN = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent";
const GEMINI_KEY = () => process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "";

/** Telegram getFile → bytes (the webhook downloads nothing itself; the token stays server-side). */
export async function telegramFileBytes(fileId: string): Promise<{ bytes: Buffer; mime: string } | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  const meta = (await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, {
    signal: AbortSignal.timeout(15_000),
  })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null)) as { result?: { file_path?: string; file_size?: number } } | null;
  const filePath = meta?.result?.file_path;
  if (!filePath || (meta?.result?.file_size ?? 0) > 15_000_000) return null;
  const response = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!response?.ok) return null;
  const mime = /\.(oga|ogg|opus)$/i.test(filePath) ? "audio/ogg" : /\.png$/i.test(filePath) ? "image/png" : /\.webp$/i.test(filePath) ? "image/webp" : "image/jpeg";
  return { bytes: Buffer.from(await response.arrayBuffer()), mime };
}

/** تسجيل صوتي → نص حرفي (دارجة/عربية/فرنسية/إنجليزية). null = ما فهمتش ولا الموديل ما جاوبش. */
export async function transcribeVoice(audio: Buffer, mime: string): Promise<string | null> {
  const key = GEMINI_KEY();
  if (!key) return null;
  const body = {
    contents: [
      {
        parts: [
          {
            text:
              "Transcribe this voice message VERBATIM. It may be Moroccan Darija, Arabic, French or English — keep the language it was spoken in, do not translate. Reply with ONLY the transcription, nothing else. If the audio is unintelligible or empty, reply with exactly: EMPTY",
          },
          { inlineData: { mimeType: mime.split(";")[0] || "audio/ogg", data: audio.toString("base64") } },
        ],
      },
    ],
  };
  const response = await fetch(GEN, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!response?.ok) {
    console.error("[telegram/voice] transcribe failed:", response?.status ?? "network");
    return null;
  }
  const json = (await response.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  const text = (json?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join(" ").trim();
  if (!text || /^empty[\s\d:.-]*$/i.test(text)) return null;
  return text.slice(0, 2000);
}

/** صورة داخلة → تحليل بالرؤية (نفس مسار الشات: Auto كيبدل لموديل شاف). */
export async function analyzePhoto(bytes: Buffer, mime: string, question: string): Promise<string> {
  const done = await routeChatComplete(
    "auto",
    [{ role: "user", content: question, images: [`data:${mime};base64,${bytes.toString("base64")}`] }],
    { maxTokens: 1500, temperature: 0.4, skipArabicDemotion: true },
  );
  return done.content.trim();
}
