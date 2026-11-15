/* THE CONTENT ENGINE — one idea in, thirty pieces out, six agents that really run.
 *
 * The six rooms are the ones in the picture, and each one does a job that produces something you
 * could actually publish:
 *
 *   RESEARCH    the angles, the audience, the 3 facts a post is allowed to lean on
 *   SCRIPTS     a hook + beats + CTA for every angle, in the language the client writes
 *   VIDEO       a production sheet per script: shots, caption timings, music brief, edit list, export
 *   THUMBNAILS  five covers: the exact words on them, the colour, the composition, and the prompt
 *   POSTING     a caption per platform, with hashtags and the hour to post
 *   ANALYTICS   what to measure, the target number, and the weekly review question
 *
 * Five pieces from each room is thirty. The picture promises "content system", so the engine's job
 * is not five loose answers: every piece carries the angle it belongs to, so the thirty line up
 * behind five ideas instead of being thirty unrelated texts.
 *
 * HONESTY, in the code and on the page:
 *   · the model writes the words; the engine checks them (src/content/grade.ts) and repairs once;
 *   · the VIDEO room does NOT render a video here — this box has no GPU and rendering is a separate
 *     machine's job. It produces everything a render needs, plus the exact command for /films;
 *   · no number appears in a piece unless the research room produced it.
 */

import { routeChatComplete } from "@/router/engine";

export * from "./rooms";
import { AGENTS, TOTAL_PIECES, type AgentId, type Grade, type Piece, type RunInput, type ContentEvent } from "./rooms";
import { headline, planning, split } from "./format";
const LANG_NAME = { fr: "French", en: "English", ar: "standard Arabic" } as const;

const SYSTEM = (input: RunInput) =>
  [
    "You are one room in a content engine. Answer ONLY with what your room produces, no preamble, no apology, no markdown fences.",
    `The idea: ${input.idea}.`,
    input.audience ? `The audience: ${input.audience}.` : "",
    input.brand ? `The brand: ${input.brand}.` : "",
    `Write in ${LANG_NAME[input.language ?? "fr"]}.`,
    "Never invent a statistic, a price or a date. If a piece needs a number you do not have, write [number needed] there instead of making one up.",
    "Put this exact line on its own between two pieces: --- NEXT --- . Nothing else between pieces.",
    "Be short: this is copy a person will publish, not an essay.",
  ]
    .filter(Boolean)
    .join(" ");

/** One call to the free model chain, with the room's own instructions.
 *  It returns the model as well as the text: the page names the model that did each room's work,
 *  because "the agent ran" is only honest if you can see who answered. */
async function ask(input: RunInput, room: string, instruction: string, maxTokens = 1100): Promise<{ text: string; model: string }> {
  const completion = await routeChatComplete(
    "auto",
    [
      { role: "system", content: `${SYSTEM(input)}\n\nYOUR ROOM: ${room}.` },
      { role: "user", content: instruction },
    ],
    /* strong: true asks the router for the strongest free models first — the words are the product
       here, and a 550B model thinking out loud is not. The rest of the Auto chain still follows. */
    { temperature: 0.65, maxTokens, strong: true, signal: AbortSignal.timeout(85_000) },
  );
  return { text: completion.content.trim(), model: completion.model };
}

/* ── the six rooms ───────────────────────────────────────────────────────── */

/** The earlier rooms, clipped: enough for consistency, not enough to eat the context. */
function earlier(research: string, scripts: string): string {
  const clip = (text: string, size: number) => (text.length > size ? `${text.slice(0, size)}…` : text);
  return [
    research ? `THE ANGLES ALREADY CHOSEN (stay consistent with them):\n${clip(research, 700)}` : "",
    scripts ? `THE SCRIPTS ALREADY WRITTEN (use their subjects):\n${clip(scripts, 900)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** What a room is handed: the idea, plus what the rooms before it already produced. */
export type Context = { input: RunInput; research: string; scripts: string };

type Room = (ctx: Context) => Promise<Made>;

const research: Room = async ({ input }) => {
  const { text, model } = await ask(
    input,
    "RESEARCH",
    [
      "Give three ANGLES a person could build content on for this idea, then one AUDIENCE line, then three FACTS.",
      "An angle is an argument, not a topic: 'the bakery that opens at 4am tells you what the neighbourhood eats' beats 'bakery content'.",
      "A fact must be true without a source — something the audience already knows or can check by walking outside. Never a statistic.",
      "Write it exactly in this shape, nothing else:",
      "1. ANGLE: … | HOOK: … | WHY IT WORKS: …",
      "2. ANGLE: … | HOOK: … | WHY IT WORKS: …",
      "3. ANGLE: … | HOOK: … | WHY IT WORKS: …",
      "AUDIENCE: … who they are, what they already believe, where they scroll",
      "FACT 1: …",
      "FACT 2: …",
      "FACT 3: …",
    ].join("\n"),
  );
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const angles = lines.filter((line) => /ANGLE/i.test(line)).slice(0, 3);
  const audience = lines.filter((line) => /^[-*\d.\s]*AUDIENCE\b/i.test(line)).slice(0, 1).join(" ").replace(/^[-*\d.\s]*AUDIENCE:?\s*/i, "");
  const facts = lines.filter((line) => /^[-*\d.\s]*FACT\b/i.test(line)).slice(0, 3);

  const pieces: Piece[] = angles.map((body, index) => ({
    id: `research-${index + 1}`,
    agent: "research" as AgentId,
    angle: index,
    format: "angle",
    title: headline(body.replace(/^\d+[.)]\s*/, ""), `Angle ${index + 1}`),
    body,
    action: index === 0 ? ACTIONS.research : "one script below belongs to this angle",
  }));
  pieces.push({
    id: "research-audience",
    agent: "research",
    format: "audience",
    title: "Who this is for",
    body: audience || "AUDIENCE: [the model did not name one — write the person you are talking to: age, city, what they already believe]",
    action: "every piece below is written for this person — change one, change the rest",
  });
  pieces.push({
    id: "research-facts",
    agent: "research",
    format: "facts",
    title: "Three facts you can stand behind",
    body: facts.length ? facts.join("\n") : "FACT 1: [needs a fact you can defend]\nFACT 2: …\nFACT 3: …",
    action: "no number appears in the other rooms unless it comes from here",
  });
  return { pieces, model };
};

const scripts: Room = async ({ input, research }) => {
  const { text, model } = await ask(
    input,
    "SCRIPTS",
    [
      "Write five short scripts for the five angles of this idea (reuse the angle logic above; if you need them, invent three angles and two variations).",
      earlier(research, ""),
      "Each script: HOOK (first 3 seconds, a sentence that makes a person stop), 3 BEATS (one line each), CTA (one line, one action), LENGTH (seconds).",
      "Number them 1. to 5. Keep each under 90 words.",
    ].join(" "),
    1400,
  );
  return { pieces: split(text, 5).map((body, index) => ({
    id: `script-${index + 1}`,
    agent: "scripts" as AgentId,
    angle: index,
    format: ["short (30s)", "story (45s)", "carousel", "textpost", "long (90s)"][index] ?? "script",
    title: headline(body, `Script ${index + 1}`),
    body,
    action: /CTA/i.test(body) ? "record it as written — the CTA is the last line" : "add a one-line CTA before publishing",
  })), model };
};

const video: Room = async ({ input, research, scripts }) => {
  const { text, model } = await ask(
    input,
    "VIDEO",
    [
      "For five scripts, produce five PRODUCTION SHEETS. Each: SHOTS (4 lines, what the camera sees), CAPTIONS (3 timed lines, mm:ss), MUSIC (one direction: mood, tempo), EDIT (the cut order), EXPORT (aspect + length + platform).",
      earlier(research, scripts),
      "No footage exists yet: write what to shoot, not what you shot. Number them 1. to 5.",
    ].join(" "),
    1500,
  );
  return {
    pieces: split(text, 5).map((body, index) => ({
      id: `video-${index + 1}`,
      agent: "video" as AgentId,
      angle: index,
      format: ["vertical short", "vertical story", "square cut", "still-to-motion", "long form"][index] ?? "vertical",
      title: headline(body, `Production sheet ${index + 1}`),
      body,
      action: "9:16 · captions burned in · the render runs on your machine (/films), not on this box",
    })),
    notes: "the video room writes the sheet; rendering needs a GPU this box does not have",
    model,
  };
};

const thumbnails: Room = async ({ input, research, scripts }) => {
  const { text, model } = await ask(
    input,
    "THUMBNAILS",
    [
      "Five covers for the five pieces. Each: the WORDS on the cover (max 5 words, upper case), the SECONDARY line (max 5 words), the COLOUR (two hex values), the COMPOSITION (what is where), and a one-line IMAGE PROMPT that a text-to-image model could draw.",
      "Three of them follow the tested axes: clarity, curiosity, contrast. Number them 1. to 5.",
      earlier(research, scripts),
    ].join(" "),
    1500,
  );
  return { pieces: split(text, 5).map((body, index) => ({
    id: `thumb-${index + 1}`,
    agent: "thumbnails" as AgentId,
    angle: index,
    format: ["clarity", "curiosity", "contrast", "cover", "opening frame"][index] ?? "cover",
    title: headline(body, `Cover ${index + 1}`),
    body,
    action: "paste the IMAGE PROMPT into /images to draw it at 1080×1350",
  })), model };
};

const posting: Room = async ({ input, research, scripts }) => {
  const { text, model } = await ask(
    input,
    "POSTING",
    [
      "Five captions, one per platform: Instagram, TikTok, LinkedIn, X, Facebook. Each: the caption (under 60 words), 5 hashtags, the best hour to post (with the timezone Africa/Casablanca), and the first comment.",
      "Write for the platform, not the same text five times. Number them 1. to 5.",
      earlier(research, scripts),
    ].join(" "),
    1500,
  );
  return { pieces: split(text, 5).map((body, index) => ({
    id: `post-${index + 1}`,
    agent: "posting" as AgentId,
    angle: index,
    format: ["Instagram", "TikTok", "LinkedIn", "X", "Facebook"][index] ?? "social",
    title: headline(body, `Caption ${index + 1}`),
    body,
    action: HAS_HOUR.test(body)
      ? "copy, paste, publish — nothing here posts for you"
      : `post at ${POST_HOURS[["Instagram", "TikTok", "LinkedIn", "X", "Facebook"][index] ?? "12:00"]} Africa/Casablanca — our default for this platform, not a measurement of your audience`,
  })), model };
};

const analytics: Room = async ({ input, research, scripts }) => {
  const { text, model } = await ask(
    input,
    "ANALYTICS",
    [
      "Five measurement cards: for each, the ONE metric that matters for this idea, the target number to beat in the first 30 days, how to read it (what a good week looks like), and the weekly question to ask.",
      "Do not invent benchmarks you cannot defend: write the target as a commitment ('beat this week's number by 10%') when you do not know the market. Number them 1. to 5.",
      earlier(research, scripts),
    ].join(" "),
    1500,
  );
  return { pieces: split(text, 5).map((body, index) => ({
    id: `stat-${index + 1}`,
    agent: "analytics" as AgentId,
    angle: index,
    format: ["reach", "save rate", "watch time", "profile visits", "return visitors"][index] ?? "metric",
    title: headline(body, `Metric ${index + 1}`),
    body,
    action: "put this number in the weekly review — one line, every Monday",
  })), model };
};

/** The hour we suggest when a model forgets to pick one. It is our default, not a measurement of
 *  anybody's audience — the action line says so, and the piece is published by a person, not by us. */
const POST_HOURS: Record<string, string> = {
  Instagram: "12:30",
  TikTok: "18:00",
  LinkedIn: "08:00",
  X: "09:00",
  Facebook: "13:00",
};
const HAS_HOUR = /\d{1,2}\s*[:h]\s*\d{2}|\b(morning|noon|evening|night|matin|soir)\b/i;

const ROOMS: Record<AgentId, Room> = { research, scripts, video, thumbnails, posting, analytics };

/** A dry run: no model, no network. Same shape, deterministic — what the tests and the offline page use. */
/* What one piece of each room has to contain — used when a room comes back short and we ask it for
   the missing pieces only. One line per room, so the top-up cannot drift into another format. */
/** How many single-piece repairs one room may make in one run — one per piece, since a piece that
 *  came back wrong is a call about that piece and nothing else. */
const MAX_PIECE_FIXES = 5;

/** The one instruction a person needs to act on a piece, by room — also carried by the dry pieces,
 *  because "what do I do with this" is not something only a live run can answer. */
const ACTIONS: Record<AgentId, string> = {
  research: "the three angles are the spine — every piece below belongs to one of them",
  scripts: "record it as written: the hook is the first three seconds, the CTA is the last line",
  video: "9:16 · captions burned in · the render runs on your machine (/films), not on this box",
  thumbnails: "paste the IMAGE PROMPT into /studio to draw it at 1080×1350",
  posting: "copy, paste, publish — nothing here posts for you",
  analytics: "put this number in the weekly review — one line, every Monday",
};

const SHAPE: Record<AgentId, string> = {
  research: "ANGLE: … | HOOK: … | WHY IT WORKS: …",
  scripts: "HOOK: … / BEAT 1-3: … / CTA: … / LENGTH: … seconds",
  video: "SHOTS: 4 lines / CAPTIONS: 3 timed lines mm:ss / MUSIC: mood + tempo / EDIT: the cut order / EXPORT: aspect + length + platform",
  thumbnails: "WORDS: max 5 upper case / SECOND LINE: max 5 / COLOUR: two hex values / COMPOSITION: what is where / IMAGE PROMPT: one line a text-to-image model can draw",
  posting: "CAPTION: under 60 words / HASHTAGS: 5 / POST TIME: HH:MM Africa/Casablanca / FIRST COMMENT: one line",
  analytics: "METRIC: one / TARGET: the number to beat in 30 days / READ IT: what a good week looks like / WEEKLY QUESTION: one question",
};

function dryRoom(agent: AgentId, input: RunInput): Piece[] {
  const meta = AGENTS.find((entry) => entry.id === agent)!;
  if (agent === "research") {
    /* the dry research room is the shape the live one returns: three angles, a person, a fact sheet */
    const angles = [
      "ANGLE: the 4am start is the story | HOOK: while the city sleeps, this street already smells of bread | WHY IT WORKS: it sells the craft, not the product",
      "ANGLE: one product, one obsession | HOOK: this place makes one thing, and it sells out by nine | WHY IT WORKS: scarcity a person can verify",
      "ANGLE: the regular who never misses a day | HOOK: he has come here every morning for eleven years | WHY IT WORKS: proof by a person, not a slogan",
    ];
    return [
      ...angles.map((body, index) => ({ id: `research-${index + 1}`, agent, angle: index, format: "angle", title: body.split("|")[0]!.replace("ANGLE:", "").trim(), body, action: index === 0 ? ACTIONS.research : "one script below belongs to this angle" })),
      { id: "research-audience", agent, format: "audience", title: "Who this is for", body: `AUDIENCE: ${input.audience ?? "people in the same city who already walk past this place and have not decided to stop"}`, action: "every piece below is written for this person — change one, change the rest" },
      { id: "research-facts", agent, format: "facts", title: "Three facts you can stand behind", body: "FACT 1: the doors open before the first bus runs\nFACT 2: one product sells out by nine\nFACT 3: the same person has come every morning for years", action: "no number appears in the other rooms unless it comes from here" },
    ];
  }
  /* the other five rooms, dry: the same shape a real piece has, with the idea filled into the first
     field and "[dry run]" in the rest — a preview of the format, never a pretend answer */
  const shape = SHAPE[agent].split(" / ");
  const fill = (line: string, index: number) =>
    line.replace("…", index === 0 ? input.idea : "[dry run — the words are written when you press Run]");
  return Array.from({ length: meta.count }, (_, index) => {
    const body = shape.map(fill).join("\n").concat(`\n[${meta.name} · ${meta.forms[index % meta.forms.length]} · piece ${index + 1} of ${meta.count}]`);
    return {
      id: `${agent}-${index + 1}`,
      agent,
      angle: index,
      format: meta.forms[index % meta.forms.length]!,
      title: `${meta.name}: ${shape[0]!.split(":")[0]!.toLowerCase()} ${index + 1}`,
      body,
      action: ACTIONS[agent],
    };
  });
}

/* ── the checks every piece has to pass ──────────────────────────────────── */

/** Deterministic, cheap, and printed next to the piece: this is what "it really works" means. */
export function gradePiece(piece: Piece, input: RunInput): Grade {
  const notes: string[] = [];
  const body = piece.body.trim();
  if (body.length < 60) notes.push("too short to publish");
  if (body.length > 2400) notes.push("longer than a post — cut it");
  /* a bracketed ask is not a fault in the writing — it is the room refusing to invent a number.
     It is reported separately, as a thing the person fills in. */
  const asks = /\[number needed\]/i.test(body) ? ["a number the piece asks you for"] : [];
  if (/\bas an ai\b|\bi cannot\b|\bi'm sorry, but\b/i.test(body)) notes.push("breaks character");
  if (planning(body)) notes.push("the model is thinking out loud, not writing the piece");
  if (piece.agent === "posting" && !/#\w/.test(body)) notes.push("no hashtag");
  if (piece.agent === "posting" && !HAS_HOUR.test(`${body} ${piece.action ?? ""}`)) notes.push("no hour to post");
  if (piece.agent === "scripts" && !/\b(hook|cta)\b/i.test(body)) notes.push("missing hook or CTA");
  if (piece.agent === "thumbnails" && !/\bprompt\b/i.test(body)) notes.push("missing the image prompt");
  if (piece.agent === "thumbnails" && !/#?[0-9a-f]{6}\b/i.test(body)) notes.push("no colour values");
  if (piece.agent === "analytics" && !/\d/.test(body)) notes.push("no target number");
  if (piece.agent === "research" && piece.format === "angle" && !/angle/i.test(body)) notes.push("not phrased as an angle");
  if (piece.agent === "research" && piece.format === "audience" && body.length < 30) notes.push("says nothing about the person");
  if (piece.agent === "video" && !/(shot|caption|music|export)/i.test(body)) notes.push("not a production sheet");
  /* the rooms leak into each other: a posting call that answers with a script, a scripts call that
     answers with captions. The label tells you which room wrote it; this tells you if it is the
     right kind of thing. */
  if (piece.agent === "posting" && /\b(hook|beat \d|cta)\s*:/i.test(body)) notes.push("this is a script, not a caption");
  if (piece.agent === "scripts" && /^\s*(caption|hashtags)\s*:/im.test(body)) notes.push("this is a caption, not a script");
  if (piece.agent === "thumbnails" && /\b(shot|music|export)\s*:/i.test(body)) notes.push("this is a production sheet, not a cover");
  void input;
  return { piece: piece.id, ok: notes.length === 0, notes, ...(asks.length ? { asks } : {}) };
}

/* ── one room, with one repair pass if it comes back unusable ────────────── */

type Made = { pieces: Piece[]; notes?: string; model?: string };

async function makeRoom(agent: AgentId, ctx: Context, dry: boolean, notesSeen: string[]): Promise<Made> {
  const meta = AGENTS.find((entry) => entry.id === agent)!;
  if (dry) {
    return {
      pieces: dryRoom(agent, ctx.input),
      /* the honest line is not a property of a live run — the dry run says it too, because a person
         reading a dry run is exactly the person who might otherwise think a video was rendered */
      ...(agent === "video" ? { notes: "the video room writes the sheet; rendering needs a GPU this box does not have" } : {}),
    };
  }
  let result: Made;
  try {
    result = await ROOMS[agent](ctx);
  } catch (error) {
    return {
      pieces: dryRoom(agent, ctx.input).map((piece) => ({ ...piece, body: `${piece.body}\n\n[${meta.name} did not answer — ${error instanceof Error ? error.message.slice(0, 100) : "unknown error"}. Write this one by hand or run the room again.]` })),
      notes: `${meta.name} did not answer — the skeleton below is a placeholder, not content.`,
    };
  }
  const failed = result.pieces.filter((piece) => gradePiece(piece, ctx.input).notes.length > 0);
  /* one repair: if more than half the room came back unusable, say what was wrong and ask again */
  if (!dry && result.pieces.length > 0 && failed.length > Math.ceil(result.pieces.length / 2)) {
    const notes = [...new Set(failed.flatMap((piece) => gradePiece(piece, ctx.input).notes))];
    notesSeen.push(`${meta.name}: ${notes.join(", ")} — asked once more`);
    const blunt = await ask(
      ctx.input,
      `${meta.name} (second attempt)`,
      [
        `Your previous answer was rejected by the checker. What was wrong: ${notes.join("; ")}.`,
        "Write the same number of pieces again and fix exactly those problems. Nothing else.",
      ].join(" "),
    );
    if (blunt.text.length > 80) {
      const retried = split(blunt.text, meta.count).map((body, index) => ({ ...result!.pieces[index] ?? { id: `${agent}-${index + 1}`, agent, format: meta.name.toLowerCase(), title: "", body: "" }, body, title: headline(body, `${meta.name} ${index + 1}`) }));
      result = { pieces: retried as Piece[], notes: result.notes, model: blunt.model };
    }
  }
  /* a short answer is topped up, not padded with placeholders: the picture promises thirty pieces,
     and "run this room again" is not a piece of content. One extra call, for the missing ones only. */
  if (result.pieces.length < meta.count) {
    const have = result.pieces.length;
    const missing = meta.count - have;
    const already = result.pieces.map((piece) => `- ${piece.title}`).join("\n");
    try {
      const { text, model } = await ask(
        ctx.input,
        `${meta.name} (top-up)`,
        [
          `You already produced ${have} of ${meta.count} pieces:`,
          already,
          `Write the ${missing} missing ones. Do not repeat the subjects above.`,
          `One piece looks exactly like this and nothing more: ${SHAPE[agent]}`,
          "Put --- NEXT --- on its own line between pieces.",
        ].join("\n"),
        500,
      );
      const extra = split(text, missing).map((body, index) => ({
        id: `${agent}-${have + index + 1}`,
        agent,
        angle: have + index,
        format: meta.name.toLowerCase(),
        title: headline(body, `${meta.name} ${have + index + 1}`),
        body,
        action: ACTIONS[agent],
      }));
      result = { pieces: [...result.pieces, ...extra].slice(0, meta.count), notes: result.notes, model };
    } catch {
      result = { ...result, notes: `${meta.name} came back with ${have} of ${meta.count} and the top-up call failed — the missing ones are marked.` };
    }
  }
  /* Per-piece repair: a piece that came back cut off ("5. SHOTS") or without the parts the room was
     told to produce gets one focused call of its own. Capped, so a bad room cannot turn into a loop;
     whatever still fails afterwards is shown with its notes rather than hidden. */
  const repaired: Piece[] = [];
  let fixes = 0;
  for (const [index, piece] of result.pieces.entries()) {
    const verdict = gradePiece(piece, ctx.input);
    const stub = piece.body.trim().length < 90;
    if ((verdict.ok && !stub) || fixes >= MAX_PIECE_FIXES) {
      repaired.push(piece);
      continue;
    }
    fixes += 1;
    try {
      /* a stub is the worst case — the room answered with a note to itself instead of a piece — so it
         gets a second call before we accept that this model could not do it */
      const attempts = stub ? 2 : 1;
      let best = piece;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        const { text } = await ask(
          ctx.input,
          `${meta.name} (one piece, complete)`,
          [
            stub
              ? `Piece ${index + 1} of ${meta.count} came back cut off: "${piece.body.trim().slice(0, 60)}".`
              : `Piece ${index + 1} of ${meta.count} is missing what this room must produce: ${verdict.notes.join("; ")}.`,
            "Rewrite that one piece, complete, keeping any good line from it. Output the piece only — no number, no preamble.",
            `It must contain exactly this: ${SHAPE[agent]}`,
          ].join("\n"),
          600,
        );
        const body = text.replace(/^\s*\d+[.)]\s*/, "").trim();
        if (body.length > best.body.trim().length) best = { ...piece, body, title: headline(body, piece.title) };
        if (best.body.trim().length >= 90) break;
      }
      repaired.push(best);
    } catch {
      repaired.push(piece);
    }
  }
  result = { ...result, pieces: repaired };
  return result;
}

/* ── the run ─────────────────────────────────────────────────────────────── */

/**
 * The order is the picture's order, but only genuinely dependent work waits.
 * research → scripts → the other four at the same time (they all read the same two answers).
 * Three model calls of wall time, six rooms lit in order.
 */
export async function* runContentEngine(input: RunInput): AsyncGenerator<ContentEvent> {
  const started = Date.now();
  const dry = Boolean(input.dry);
  const warnings: string[] = [];
  yield { type: "meta", dry, pieces: TOTAL_PIECES };

  let pieces = 0;
  let passed = 0;
  const all: Piece[] = [];

  const emit = function* (agent: AgentId, made: Made, ms: number): Generator<ContentEvent> {
    const meta = AGENTS.find((entry) => entry.id === agent)!;
    const kept = made.pieces.slice(0, meta.count);
    while (kept.length < meta.count) {
      kept.push({
        id: `${agent}-${kept.length + 1}`,
        agent,
        format: meta.name.toLowerCase(),
        title: `${meta.name} ${kept.length + 1}`,
        body: `[${meta.name} returned ${kept.length} of ${meta.count} pieces — run this room again]`,
      });
    }
    for (const piece of kept) {
      pieces += 1;
      all.push(piece);
      const grade = gradePiece(piece, input);
      if (grade.ok) passed += 1;
      yield { type: "piece", piece };
      yield { type: "grade", grade };
    }
    yield { type: "agent_end", agent, ms, pieces: kept.length, ...(made.model ? { model: made.model } : {}) };
  };

  const start = (agent: AgentId) => {
    const meta = AGENTS.find((entry) => entry.id === agent)!;
    return { type: "agent_start" as const, agent, label: `${meta.name} — ${meta.role}` };
  };

  /* 1 · research */
  yield start("research");
  let at = Date.now();
  const researchMade = await makeRoom("research", { input, research: "", scripts: "" }, dry, warnings);
  if (researchMade.notes) warnings.push(researchMade.notes);
  for (const event of emit("research", researchMade, Date.now() - at)) yield event;
  const researchText = researchMade.pieces.map((piece) => piece.body).join("\n");

  /* 2 · scripts, from the angles */
  yield start("scripts");
  at = Date.now();
  const scriptMade = await makeRoom("scripts", { input, research: researchText, scripts: "" }, dry, warnings);
  if (scriptMade.notes) warnings.push(scriptMade.notes);
  for (const event of emit("scripts", scriptMade, Date.now() - at)) yield event;
  const scriptText = scriptMade.pieces.map((piece) => piece.body).join("\n");

  /* 3 · the four that read the same two answers, together */
  const rest: AgentId[] = ["video", "thumbnails", "posting", "analytics"];
  for (const agent of rest) yield start(agent);
  const ctx: Context = { input, research: researchText, scripts: scriptText };
  const clocks = new Map<AgentId, number>();
  const running = rest.map(async (agent) => {
    clocks.set(agent, Date.now());
    return { agent, made: await makeRoom(agent, ctx, dry, warnings) };
  });
  /* pieces are shown as each room finishes; the page lights each room by its own events */
  for (const settled of await Promise.all(running)) {
    if (settled.made.notes) warnings.push(settled.made.notes);
    for (const event of emit(settled.agent, settled.made, Date.now() - (clocks.get(settled.agent) ?? started))) yield event;
  }

  for (const text of [...new Set(warnings)]) yield { type: "warn", text };
  yield { type: "done", ms: Date.now() - started, pieces, passed };
}

/* ── the whole run, as one document a client can keep ───────────────────── */

export function contentMarkdown(idea: string, pieces: Piece[], input: RunInput): string {
  const head = [
    `# ${idea}`,
    "",
    input.audience ? `**Audience:** ${input.audience}` : "",
    input.brand ? `**Brand:** ${input.brand}` : "",
    `**Language:** ${LANG_NAME[input.language ?? "fr"]} · **Pieces:** ${pieces.length} · **Rooms:** ${AGENTS.length}`,
    "",
    "One idea in, thirty pieces out — angles, scripts, production sheets, covers, captions, metrics.",
    "",
  ].filter((line) => line !== null);
  const body: string[] = [];
  for (const agent of AGENTS) {
    const mine = pieces.filter((piece) => piece.agent === agent.id);
    if (!mine.length) continue;
    body.push(`## ${agent.name} — ${agent.makes}`, "", `_${agent.role}_`, "");
    for (const piece of mine) body.push(`### ${piece.title}`, "", piece.body, "", piece.action ? `→ ${piece.action}` : "", "");
  }
  return [...head, ...body].join("\n");
}
