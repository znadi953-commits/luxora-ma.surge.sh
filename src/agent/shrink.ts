/* Keep the model's context small without losing the part that matters.
 *
 * A tool result is read for two things: what it found (usually at the start) and how it ended
 * (a total, an error, the last lines of a log). Pasting 40 KB of it into the next turn costs tokens,
 * slows every later step and pushes the user's own question out of the window. This shrinks the text
 * in three cheap moves — collapse repeated lines, keep the head, keep the tail — and says how much
 * was cut, so the model can ask for more instead of guessing.
 *
 * The idea comes from the "compress before it reaches the model" school of tooling; this
 * implementation is Zin's own and does no network calls.
 */

export function shrinkToolText(input: string, max = 6_000): string {
  const raw = (input ?? "").trim();
  if (raw.length <= max) return raw;

  /* 1. identical lines repeated (a log, a table of the same row) become one line and a count */
  const seen = new Map<string, number>();
  const order: string[] = [];
  for (const line of raw.split("\n")) {
    const key = line.trim();
    if (!key) continue;
    if (seen.has(key)) {
      seen.set(key, (seen.get(key) ?? 1) + 1);
      continue;
    }
    seen.set(key, 1);
    order.push(line);
  }
  const collapsed = order.map((line) => {
    const count = seen.get(line.trim()) ?? 1;
    return count > 1 ? `${line}   (×${count})` : line;
  });
  const text = collapsed.join("\n");
  if (text.length <= max) return text;

  /* 2. head and tail: the finding is at the top, the error or the total at the bottom */
  const head = Math.floor(max * 0.62);
  const tail = Math.floor(max * 0.3);
  const cut = text.length - head - tail;
  return `${text.slice(0, head)}\n\n…[${cut.toLocaleString("en-US")} characters cut from the middle of a ${text.length.toLocaleString("en-US")}-character result. If the answer might be in the part that was cut, ask for that part specifically — for example a section number, a file name or a narrower question.]…\n\n${text.slice(-tail)}`;
}
