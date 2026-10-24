import { loadConfig } from "@/router/config";
import { autoChain, routeChatComplete } from "@/router/engine";
import { getProvider } from "@/router/providers";

import { VoiceError } from "./errors";

/* Small text jobs for the voice tools, done by the AI Router's free providers
   only (never a paid one, even when Auto lists it): Darija in Latin letters ⇄
   Arabic letters, and translations. Server-only module. */

export const CONVERSIONS = {
  arabic:
    "Rewrite the user's Moroccan Darija text, written in Latin letters (Arabizi: 3 = ع, 7 = ح, 9 = ق, 5 or kh = خ, gh = غ, ch = ش, 2 = ء), in Arabic letters the way Moroccans write Darija. Keep the same Darija words and meaning; never turn it into Standard Arabic. Words that are already in Arabic letters stay as they are. Reply with the rewritten text only.",
  latin:
    "Rewrite the user's text — Moroccan Darija or Arabic in Arabic letters — in Latin letters the way Moroccans type Darija on their phones (3 for ع, 7 for ح, 9 for ق, kh, gh, ch). Keep the same words; do not translate. Reply with the rewritten text only.",
  english: "Translate the user's text into natural English. It may be Moroccan Darija (Arabic or Latin letters), Arabic, French or another language. Reply with the translation only.",
  french: "Translate the user's text into natural French. It may be Moroccan Darija (Arabic or Latin letters), Arabic, English or another language. Reply with the translation only.",
  darija:
    "Translate the user's text into Moroccan Darija written in Latin letters the way Moroccans type it (3 for ع, 7 for ح, 9 for ق, kh, gh, ch). Reply with the translation only.",
} as const;

export type Conversion = keyof typeof CONVERSIONS;
export const MAX_CONVERT_CHARS = 6000;

export async function convertText(text: string, to: Conversion): Promise<string> {
  return (await convertTextVia(text, to)).text;
}

/** Same, telling which provider/model answered. */
export async function convertTextVia(text: string, to: Conversion): Promise<{ text: string; via: string }> {
  const clean = text.trim();
  if (!clean) throw new VoiceError(400, "There is no text to convert.");
  if (clean.length > MAX_CONVERT_CHARS) throw new VoiceError(400, `That is too long — ${MAX_CONVERT_CHARS} characters at most.`);
  const system = CONVERSIONS[to];
  if (!system) throw new VoiceError(400, "Unknown conversion.");

  const config = await loadConfig();
  const chain = autoChain(config).filter((entry) => getProvider(entry.provider)?.tier !== "paid");
  if (!chain.length) throw new VoiceError(400, "No free AI provider is connected — add one in the Router.");
  let last = "";
  for (const entry of chain) {
    try {
      const result = await routeChatComplete(
        `${entry.provider}/${entry.model}`,
        [
          { role: "system", content: system },
          { role: "user", content: clean },
        ],
        { temperature: 0.2 },
      );
      const answer = result.content.replace(/^["'“”«»]+|["'“”«»]+$/g, "").trim();
      if (answer) return { text: answer, via: `${result.provider}/${result.model}` };
    } catch (caught) {
      last = caught instanceof Error ? caught.message : String(caught);
    }
  }
  throw new VoiceError(502, `The free AI providers are busy: ${last.slice(0, 200)}`);
}
