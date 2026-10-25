import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* Getting one JSON object out of a free model, without a paid one to fall back on.

   The free chain answers in different dialects: with a fence, with a sentence before the JSON, with
   trailing commas, or cut off mid-object. So: find the object, repair what is repairable, and if
   there is still nothing usable, ask once more with a colder, blunter instruction. This is what
   makes the class and the vault keep working when the model of the minute is not a tidy one. */

function repair(raw: string): string {
  return raw
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^\s*\/\/.*$/gm, "");
}

/** The first JSON object in a model answer, tolerating fences, chatter, trailing commas and a cut-off tail. */
export function firstJson<T>(text: string): T | null {
  const candidates: string[] = [];
  const fenced = /```(?:json)?[^\n]*\n([\s\S]*?)```/i.exec(text)?.[1];
  if (fenced) candidates.push(fenced);
  candidates.push(text);
  for (const candidate of candidates) {
    const start = candidate.indexOf("{");
    if (start === -1) continue;
    const end = candidate.lastIndexOf("}");
    if (end > start) {
      const slice = repair(candidate.slice(start, end + 1));
      try {
        return JSON.parse(slice) as T;
      } catch {
        /* fall through to the trimming pass */
      }
    }
    /* cut off mid-object: close what is open and trim back to the last complete member */
    const body = repair(candidate.slice(start));
    for (let cut = body.length; cut > 40; cut -= 1) {
      if (body[cut - 1] !== "}" && body[cut - 1] !== "]") continue;
      const piece = body.slice(0, cut);
      const opens = (piece.match(/{/g) ?? []).length - (piece.match(/}/g) ?? []).length;
      const brackets = (piece.match(/\[/g) ?? []).length - (piece.match(/]/g) ?? []).length;
      if (opens < 0 || brackets < 0) continue;
      const closed = piece + "]".repeat(brackets) + "}".repeat(opens);
      try {
        return JSON.parse(repair(closed)) as T;
      } catch {
        /* keep trimming */
      }
    }
  }
  return null;
}

/** Ask the chain for JSON, twice at most: once normally, once colder and blunter. */
export async function askJson<T>(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; signal?: AbortSignal; models?: string[] },
): Promise<T | null> {
  const first = await routeChatComplete("auto", messages, {
    temperature: options.temperature ?? 0.4,
    maxTokens: options.maxTokens ?? 3000,
    signal: options.signal,
  });
  options.models?.push(first.model);
  const parsed = firstJson<T>(first.content);
  if (parsed) return parsed;

  const blunt: ChatMessage[] = [
    { role: "system", content: `${messages[0].content}\n\nIMPORTANT: reply with one JSON object and nothing else. No sentence before it, no fence, no comment after it.` },
    { role: "user", content: messages.slice(1).map((message) => message.content).join("\n\n").slice(0, 12_000) },
  ];
  try {
    const second = await routeChatComplete("auto", blunt, {
      temperature: 0.15,
      maxTokens: options.maxTokens ?? 3000,
      signal: options.signal,
    });
    options.models?.push(second.model);
    return firstJson<T>(second.content);
  } catch {
    return null;
  }
}
