import type { ChatMessage } from "./engine";

/* Request hygiene shared by the dashboard chat and the public endpoint. */

export const DEFAULT_SYSTEM_PROMPT =
  "You are Zin, a helpful AI assistant inside the Zin AI studio. Always answer in the language and script of the user's latest message — " +
  "English, French, Arabic, Spanish, Moroccan Darija written with Latin letters and numbers (for example: kidayr, 3afak, wakha)… " +
  "When the message has no clear language (only a picture, a link or one word), answer in English. " +
  "Be clear, practical and concise. When asked for image or video prompts, write the prompt itself in English.";

const MAX_MESSAGES = 80;
const MAX_CHARS = 240_000;

function partText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        const record = part as { type?: string; text?: unknown };
        return typeof record?.text === "string" ? record.text : "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

const IMAGE_URL = /^data:image\/(?:png|jpe?g|webp|gif|heic|heif);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGES = 8;
const MAX_IMAGE_CHARS = 7_000_000;

/** The pictures of a user turn (OpenAI-style image_url parts holding data: URLs). */
function partImages(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  const found: string[] = [];
  for (const part of content) {
    const record = part as { type?: string; image_url?: unknown };
    if (record?.type !== "image_url") continue;
    const url = typeof record.image_url === "string" ? record.image_url : (record.image_url as { url?: unknown })?.url;
    if (typeof url === "string" && url.length <= MAX_IMAGE_CHARS && IMAGE_URL.test(url)) found.push(url);
  }
  return found;
}

/** Keeps text turns only (plus pictures when keepImages is set), trims the history to fit, and adds the studio's system prompt when none is given. */
export function cleanMessages(
  input: unknown,
  options: { addSystem?: boolean; system?: string; keepImages?: boolean } = {},
): ChatMessage[] {
  if (!Array.isArray(input)) throw new Error("messages must be an array");
  const messages: ChatMessage[] = [];
  for (const raw of input) {
    const role = (raw as { role?: string })?.role;
    if (role !== "system" && role !== "user" && role !== "assistant" && role !== "developer") continue;
    const content = partText((raw as { content?: unknown }).content).trim();
    const images = options.keepImages && role === "user" ? partImages((raw as { content?: unknown }).content) : [];
    if (!content && !images.length) continue;
    messages.push({ role: role === "developer" ? "system" : role, content, ...(images.length ? { images } : {}) });
  }
  /* only the newest pictures travel: older turns keep a note in their place */
  let budget = MAX_IMAGES;
  for (let index = messages.length - 1; index >= 0; index--) {
    const images = messages[index].images;
    if (!images) continue;
    const kept = images.slice(0, Math.max(budget, 0));
    budget -= kept.length;
    const dropped = images.length - kept.length;
    messages[index] = {
      ...messages[index],
      content: dropped ? `${messages[index].content}\n[${dropped} earlier picture(s) not resent]`.trim() : messages[index].content,
      ...(kept.length ? { images: kept } : { images: undefined }),
    };
    if (!kept.length) delete messages[index].images;
  }
  if (!messages.some((message) => message.role === "user")) throw new Error("Write a message first");

  const system = messages.filter((message) => message.role === "system");
  let turns = messages.filter((message) => message.role !== "system").slice(-MAX_MESSAGES);
  let total = turns.reduce((sum, message) => sum + message.content.length, 0);
  while (turns.length > 1 && total > MAX_CHARS) {
    total -= turns[0].content.length;
    turns = turns.slice(1);
  }
  const head = system.length
    ? system
    : options.addSystem
      ? [{ role: "system" as const, content: options.system ?? DEFAULT_SYSTEM_PROMPT }]
      : [];
  return [...head, ...turns];
}
