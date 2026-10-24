import type { ChatMessage } from "./engine";

/* Request hygiene shared by the dashboard chat and the public endpoint. */

export const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful assistant inside the user's AI studio. Always answer in the language and script the user writes in — " +
  "including Moroccan Darija written with Latin letters and numbers (for example: kidayr, 3afak, wakha), French or English. " +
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

/** Keeps text turns only, trims the history to fit, and adds the studio's system prompt when none is given. */
export function cleanMessages(input: unknown, options: { addSystem?: boolean; system?: string } = {}): ChatMessage[] {
  if (!Array.isArray(input)) throw new Error("messages must be an array");
  const messages: ChatMessage[] = [];
  for (const raw of input) {
    const role = (raw as { role?: string })?.role;
    if (role !== "system" && role !== "user" && role !== "assistant" && role !== "developer") continue;
    const content = partText((raw as { content?: unknown }).content).trim();
    if (!content) continue;
    messages.push({ role: role === "developer" ? "system" : role, content });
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
