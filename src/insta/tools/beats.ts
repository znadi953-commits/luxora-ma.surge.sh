import { NUMBER_SOURCE, PROPER_SOURCE, count, words } from "./text";

/* beats — turns a Reel script into a timed beat sheet before it is recorded:
   how long each line takes to say, stacked into timecodes, with the four
   things that kill a Reel in the edit flagged (a hook past 3 s, a beat over
   4 s, a run of lines with nothing concrete, no loop back to the hook).
   Port of beats.py (instagram-agent-skill, MIT). Timings are an estimate from
   the word count at a speaking rate: 165 words a minute by default, most
   people land between 150 and 200 (Darija is often faster). */

const SENT_RE = /[^.!?؟]+[.!?؟]*/g;
const STOPWORDS = new Set(
  (
    "the a an and or but if of to in on for with that this it is are was were be been you your i my me we our they " +
    "them he she so just not no do did does have has had will can at as by from out up off one all " +
    "le la les un une des et ou mais de du à au aux en pour avec que qui ce cet cette il elle on nous vous ils elles " +
    "je tu ne pas est sont c'est " +
    "o w f fi l li dyal had hadi hada hadchi 3la m3a ana nta nti howa hiya ma machi wach ila bach ghir kayn kan kant " +
    "rah ra daba"
  ).split(" "),
);

export const HOOK_WINDOW = 3; // seconds. Past this, the thumb has already decided.
export const MAX_BEAT = 4; // seconds on one idea with no change on screen.
const ABSTRACT_RUN = 3; // beats in a row with nothing checkable in them.

export type Beat = {
  n: number;
  start: number;
  dur: number;
  words: number;
  text: string;
  concrete: number;
  label: "" | "HOOK" | "CTA" | "HOOK/CTA" | "MID";
  flags: string[];
};

export type BeatSheet = {
  wpm: number;
  target: number | null;
  totalSeconds: number;
  totalWords: number;
  beats: Beat[];
  notes: string[];
};

function concreteCount(text: string): number {
  return count(NUMBER_SOURCE, text).length + count(PROPER_SOURCE, text, "gmu").length;
}

function splitBeats(raw: string, wps: number): string[] {
  const beats: string[] = [];
  for (const line of raw.split("\n").map((value) => value.trim())) {
    if (!line) continue;
    if (words(line).length / wps <= MAX_BEAT * 1.5) {
      beats.push(line);
      continue;
    }
    /* a long paragraph: break it at sentence ends so the timings mean something */
    const parts = (line.match(SENT_RE) ?? []).map((part) => part.trim()).filter(Boolean);
    let buffer = "";
    for (const part of parts) {
      const candidate = `${buffer} ${part}`.trim();
      if (buffer && words(candidate).length / wps > MAX_BEAT) {
        beats.push(buffer);
        buffer = part;
      } else buffer = candidate;
    }
    if (buffer) beats.push(buffer);
  }
  return beats;
}

export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

export function beatSheet(raw: string, wpm = 165, target: number | null = null): BeatSheet | null {
  const wps = wpm / 60;
  const lines = splitBeats(raw, wps);
  if (!lines.length) return null;

  const beats: Beat[] = [];
  let at = 0;
  lines.forEach((text, index) => {
    const n = words(text).length;
    const dur = n / wps;
    beats.push({ n: index + 1, start: round2(at), dur: round2(dur), words: n, text, concrete: concreteCount(text), label: "", flags: [] });
    at += dur;
  });
  const total = at;

  /* label the positions a Reel is built around */
  for (const beat of beats) if (beat.n === 1 || beat.start + beat.dur <= HOOK_WINDOW) beat.label = "HOOK";
  const last = beats[beats.length - 1]!;
  last.label = last.label !== "HOOK" ? "CTA" : "HOOK/CTA";
  const half = total / 2;
  for (const beat of beats) if (!beat.label && beat.start <= half && half < beat.start + beat.dur) beat.label = "MID";

  const notes: string[] = [];
  const first = beats[0]!;
  if (first.dur > HOOK_WINDOW) {
    first.flags.push(`hook runs ${first.dur.toFixed(1)}s, past the ${HOOK_WINDOW}s mark`);
    notes.push(
      `Beat 1 takes ${first.dur.toFixed(1)}s to say. Cut it to ${Math.floor(HOOK_WINDOW * wps)} words or fewer, or the hook lands after the decision has been made.`,
    );
  }
  if (first.concrete === 0) notes.push("Beat 1 has no number and no name in it. Hooks without something checkable are the ones that get scrolled.");

  for (const beat of beats) if (beat.dur > MAX_BEAT) beat.flags.push(`${beat.dur.toFixed(1)}s on one beat`);
  const long = beats.filter((beat) => beat.dur > MAX_BEAT).map((beat) => beat.n);
  if (long.length) {
    notes.push(
      `Beat(s) ${long.join(", ")} run past ${MAX_BEAT}s. Either split the line or change what is on screen inside it. A static frame is where people leave.`,
    );
  }

  let run = 0;
  let runStart: number | null = null;
  for (const beat of beats) {
    if (beat.concrete === 0) {
      run++;
      runStart ??= beat.n;
      if (run === ABSTRACT_RUN) notes.push(`Beats ${runStart}-${beat.n} have nothing concrete in them. Put a number, a name or a price in one of them.`);
    } else {
      run = 0;
      runStart = null;
    }
  }

  /* does the last line hand you back to the first one? */
  const key = (text: string) => new Set(words(text).map((word) => word.toLowerCase()).filter((word) => !STOPWORDS.has(word)));
  const firstWords = key(first.text);
  const loop = [...key(last.text)].filter((word) => firstWords.has(word)).sort();
  notes.push(
    loop.length
      ? `Loops: the last beat repeats "${loop.slice(0, 3).join(", ")}" from the hook. Second watches are free reach.`
      : "No loop. The last beat shares no word with the hook, so the video ends flat. Echoing one word from beat 1 is the cheapest replay you get.",
  );

  if (target) {
    const delta = total - target;
    if (Math.abs(delta) <= target * 0.1) notes.push(`Length is on target (${total.toFixed(1)}s against ${target}s).`);
    else if (delta > 0) notes.push(`${delta.toFixed(1)}s over target. Cut about ${Math.floor(delta * wps)} words.`);
    else notes.push(`${(-delta).toFixed(1)}s under target. Either add ${Math.floor(-delta * wps)} words or shoot it short. Short is usually right.`);
  }

  return {
    wpm,
    target,
    totalSeconds: round2(total),
    totalWords: beats.reduce((sum, beat) => sum + beat.words, 0),
    beats,
    notes,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
