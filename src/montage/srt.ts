import type { Cue } from "./types";

/* SubRip (.srt) in and out. */

function seconds(stamp: string): number {
  const match = /(\d+):(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?/.exec(stamp.trim());
  if (!match) return Number.NaN;
  const [, h, m, s, ms = "0"] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, "0")) / 1000;
}

export function parseSrt(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of text.replace(/\r/g, "").replace(/^\uFEFF/, "").split(/\n{2,}/)) {
    const lines = block.split("\n").filter((line) => line.trim() !== "");
    const timing = lines.findIndex((line) => line.includes("-->"));
    if (timing < 0) continue;
    const [from, to] = lines[timing]!.split("-->");
    const start = seconds(from ?? "");
    const end = seconds(to ?? "");
    const words = lines.slice(timing + 1).join("\n").replace(/<[^>]+>/g, "").trim();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start && words) cues.push({ start, end, text: words });
  }
  return cues.sort((a, b) => a.start - b.start);
}

function stamp(value: number): string {
  const total = Math.max(0, value);
  const pad = (n: number, size = 2) => String(n).padStart(size, "0");
  const ms = Math.round((total % 1) * 1000);
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(Math.floor(total % 60))},${pad(ms === 1000 ? 999 : ms, 3)}`;
}

export function toSrt(cues: Cue[]): string {
  return cues.map((cue, index) => `${index + 1}\n${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}\n`).join("\n");
}

/** Long lines (Whisper hears whole sentences) cut into short ones that fit a
    phone screen; each piece gets a share of the time by its length. */
export function splitLongCues(cues: Cue[], maxChars = 42): Cue[] {
  const out: Cue[] = [];
  for (const cue of cues) {
    const words = cue.text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    if (cue.text.length <= maxChars || words.length < 2) {
      out.push(cue);
      continue;
    }
    const pieces: string[] = [];
    let line = "";
    for (const word of words) {
      if (line && line.length + 1 + word.length > maxChars) {
        pieces.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
      /* end a line at the end of a sentence when it is already half full */
      if (/[.!?؟…]$/.test(word) && line.length >= maxChars * 0.4) {
        pieces.push(line);
        line = "";
      }
    }
    if (line) pieces.push(line);
    /* a lonely last word joins the line before it */
    if (pieces.length > 1 && pieces.at(-1)!.split(" ").length === 1 && pieces.at(-2)!.length + pieces.at(-1)!.length < maxChars + 12) {
      const last = pieces.pop()!;
      pieces[pieces.length - 1] += ` ${last}`;
    }
    const letters = pieces.reduce((sum, piece) => sum + piece.length, 0);
    let at = cue.start;
    pieces.forEach((piece, index) => {
      const end = index === pieces.length - 1 ? cue.end : at + ((cue.end - cue.start) * piece.length) / letters;
      out.push({ start: Math.round(at * 1000) / 1000, end: Math.round(end * 1000) / 1000, text: piece });
      at = end;
    });
  }
  return out;
}
