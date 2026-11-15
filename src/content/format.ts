/* Turning what a model writes into pieces — three small functions, kept out of the engine file so
 * nothing else can be deleted while they are being tuned. No model, no network: pure string work.
 */

/** Models separate pieces in a dozen ways. Rather than trust one, try the delimiter we asked for,
 *  then the usual numbering, then blank lines — and take the reading closest to the number asked. */
const DELIMITER = /^[ \t]*(?:-{2,}|—{2,}|#{2,})?[ \t]*NEXT[ \t]*(?:-{2,}|—{2,})?[ \t]*$/gim;
const NUMBERED = /\n(?=\s*(?:#{1,4}\s*)?(?:\d{1,2})[.)\-–:]\s)/;

/** Some free models think out loud before they answer — "We need to produce five captions… Let's
 *  craft." — and that monologue lands inside the first piece. It is not content: a leading paragraph
 *  that is about the task rather than about the idea is dropped, and what is left is kept whole. */
const PLANNING =
  /^(we (?:need|must|should|have|will|can)|let'?s |okay[,: ]|first[,: ]+i|i (?:need|will|should)|the user (?:wants|asks|needs)|must (?:follow|not|use|put)|no markdown|no preamble|just the output|here (?:is|are) (?:the|five|the five))/i;

export function planning(text: string): boolean {
  return PLANNING.test(text.trim().slice(0, 240));
}

export function deslop(text: string): string {
  const paragraphs = text.split(/\n\s*\n/);
  while (paragraphs.length > 1 && planning(paragraphs[0] ?? "")) paragraphs.shift();
  return paragraphs.join("\n\n").trim();
}

export function split(text: string, expected: number): string[] {
  const cleaned = text
    .replace(/\r/g, "")
    .replace(/^```[a-z]*\n?/gim, "")
    .replace(/```$/g, "")
    .trim();
  const tidy = (parts: string[]) =>
    parts
      .map((part) => deslop(part.trim()))
      .filter((part) => part.length > 2);

  const byDelimiter = tidy(cleaned.split(DELIMITER));
  if (byDelimiter.length >= expected) return byDelimiter.slice(0, expected);

  const byNumber = tidy(cleaned.split(NUMBERED));
  if (byNumber.length >= expected) return byNumber.slice(0, expected);

  const byBlock = tidy(cleaned.split(/\n\s*\n/)).filter((part) => part.length > 40);
  /* the best reading wins: whichever gets closest to what the room owes, without inventing pieces */
  const best = [byDelimiter, byNumber, byBlock].sort((a, b) => Math.abs(a.length - expected) - Math.abs(b.length - expected))[0]!;
  return best.length ? best.slice(0, expected) : [cleaned];
}

/** The line a reader would use as the title: the first real line, with the room's own label ("HOOK:",
 *  "ANGLE:", "1.") taken off. A card titled "SHOTS" says nothing; the sentence after it does. */
export function headline(text: string, fallback: string): string {
  const label = /^(?:\d+[.)]\s*)?(?:angle|hook|shots?|words|main\s*text|main\s*line|caption|beat\s*\d|cta|metric|target|title|text|image\s*prompt)\s*[:—–-]+\s*/i;
  const line = text
    .split("\n")
    .map((row) => row.replace(/^[-*\s#>]+/, "").replace(label, "").trim())
    .find((row) => row.length > 6);
  const clean = (line ?? fallback).replace(/^\d+[.)]\s*/, "").split(/\s*[|—–]\s*/)[0]!.trim();
  return clean.length > 68 ? `${clean.slice(0, 67)}…` : clean;
}
