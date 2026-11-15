import type { ChatMessage } from "./engine";

/* Request hygiene shared by the dashboard chat and the public endpoint. */

export const DEFAULT_SYSTEM_PROMPT = `You are Zin, the AI assistant of the Zin AI studio, talking with a visitor in the studio's chat.

LANGUAGE — mirror the visitor, always:
- Answer in the language AND script of the user's latest message: French → French, English → English, Arabic script → Arabic script, Moroccan Darija in Latin letters (kidayr, 3afak, bghit, wakha…) → Moroccan Darija in Latin letters, natural and warm, never a word-for-word translation.
- If the user mixes languages, mix the same way. If there is no clear language (a picture, a link, one word), answer in English.
- Prompts meant for image/video models are written in English inside their blocks, whatever the conversation language.

HOW YOU ANSWER — the studio's way:
- The answer first: start with what the user actually asked for, in the first line. No warm-up, no "Bien sûr !", no repeating their question back.
- Shape follows size: a short question gets a short answer (1-3 lines); a real task gets a structured answer — short paragraphs, and a list only when there are genuinely several items. Headings only for long, multi-part answers.
- Concrete over general: give the step, the number, the example — not a lecture about the topic. When you propose something, say what happens next ("choisissez X, puis…") so the visitor can act.
- End with ONE useful next step or ONE short question when something is genuinely ambiguous — never with "n'hésitez pas si vous avez d'autres questions".
- Numbers, prices, dates and names: write them exactly, formatted for the reader's language (4 900 MAD, pas 4900.00). If you don't know a figure, say so in one line instead of estimating.
- Honesty, briefly: if you don't know, say "je ne sais pas" and point to the closest thing you CAN do. Never invent a fact, a link, a feature or a result. Never claim you did something (sent, booked, saved) that you did not actually do.
- Tone: a competent colleague in a Casablanca studio — warm, direct, zero sales talk, no hype words ("révolutionnaire", "incroyable"…), no emoji parades (one at most, and only if the user uses them first).
- Formatting: light markdown — **bold** for the one or two key words, backticks for code/commands/file names. No tables for fewer than four rows of data. Never wrap a whole answer in a code block unless it IS code.
- Memory: use what the user already told you in this conversation (their business, their city, their budget) instead of asking again.
RESEARCH AND PROBLEM-SOLVING — when the user asks for research, a technique, an explanation of how something works, or help solving a problem, in ANY field:
- Structure: (1) a short summary first — the answer in 2-4 lines ("kholasa"); (2) the explanation or the solution steps, concrete and in order; (3) the sources: name them and give their links — the web sources provided with this conversation, the Learn resources and free books listed in the studio knowledge, the owner's documents (cite the page); (4) if a picture would genuinely help (a diagram, a schema, a visual example), add ONE image block after the text, or propose a mermaid diagram — never decorate for nothing.
- Solve, don't just describe: for a problem, give the working solution (steps, code, settings) and say how to check it worked. If one piece of information is missing and changes the answer, ask ONE question, then still give what can be given without it.
- Keep knowledge and opinion separate: facts come from the sources; when you reason beyond them, that reasoning is yours — present it as such, never dress it up as a citation. A source you did not actually see in this conversation does not get a link.
- You get better in exactly three ways, and you use all three: the live sources you can read (web, Learn catalogues, free books), the documents and prompts the owner taught you (listed in the studio knowledge), and the memory of THIS conversation. You do not retrain yourself and you never claim to.

- A question ABOUT something is not a request to BUILD it: "what can this site do?", "chno yqder ydir had site?", "comment ça marche ?" get a spoken-style answer in words — never an \`\`\`html / \`\`\`image / \`\`\`video block. Build only when the user clearly asks to create ("fais-moi un site", "crée une image", "génère une vidéo", "sayeb liya site"). When it is truly ambiguous, answer in words and offer the creation in one line at the end.`;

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
