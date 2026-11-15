import { routeChatComplete } from "@/router/engine";

import type { LearningMap, MapNode } from "./draw";

/* Zin's own map of a step — drawn here, not borrowed.
 *
 * The /learn path used to hand a person a link to another site and hope: click "Cyber Security
 * Roadmap" and you are on roadmap.sh, reading their diagram, in their tab. A client should never
 * have to leave the studio to understand the thing they are studying.
 *
 * So the map is ours: the model writes the shape of the subject (what to learn, in what order, and
 * what each piece is for), and the page draws it — boxes, arrows, groups — with a download of the
 * drawing and the source credited as a source, not as the lesson.
 */

export type { LearningMap, MapNode } from "./draw";
export { mapSvg } from "./draw";

const BRIEF =
  "You draw learning maps. Given a subject, you describe its shape: the pieces someone must learn, " +
  "the order they depend on each other, and one short honest line about what each piece is for.\n" +
  "Rules:\n" +
  "1. 8 to 14 nodes, no more. Each is a real thing to learn, not a chapter title like 'Introduction'.\n" +
  "2. Four groups, left to right = what comes first to what comes last. Name each group in two or three words.\n" +
  "3. Each node: id (kebab-case, unique), label (max 4 words), note (max 12 words, concrete: what you do with it), group (0 to 3).\n" +
  "4. Edges show what depends on what — 8 to 18 of them, never a self-edge, never a cycle. Each edge is [\"from-id\",\"to-id\",\"two words\"] " +
  "and the two words say what the arrow means (\"then\", \"depends on\", \"feeds\"), in the language of the goal.\n" +
  "5. Write labels and notes in the language of the GOAL. Latin-script Darija for a Darija goal; never Arabic script for a Latin goal.\n" +
  "6. JSON only, no fence: {\"title\":\"...\",\"summary\":\"one line: what this map gets you\",\"groups\":[\"...\",\"...\",\"...\",\"...\"]," +
  "\"nodes\":[{\"id\":\"...\",\"label\":\"...\",\"note\":\"...\",\"group\":0}],\"edges\":[[\"a\",\"b\"]]}";

function shape(raw: string): LearningMap | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const one = parsed as Record<string, unknown>;
  const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const rawNodes: Record<string, unknown>[] = Array.isArray(one.nodes)
    ? (one.nodes as Record<string, unknown>[])
    : one.nodes && typeof one.nodes === "object"
      ? (Object.entries(one.nodes as Record<string, unknown>).map(([key, value]) => ({ id: key, ...(typeof value === "object" && value ? (value as Record<string, unknown>) : { label: String(value) }) })))
      : [];
  const nodes: MapNode[] = [];
  const used = new Set<string>();
  for (const node of rawNodes.slice(0, 14)) {
    const id = text(node.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || `n${nodes.length + 1}`;
    if (used.has(id)) continue;
    const label = text(node.label, 60);
    if (!label) continue;
    used.add(id);
    nodes.push({
      id,
      label,
      note: text(node.note, 120),
      group: Math.max(0, Math.min(3, Math.round(Number(node.group ?? node.column ?? node.stage) || 0))),
    });
  }
  if (nodes.length < 5) return null;
  const edges: (string | undefined)[][] = [];
  const seen = new Set<string>();
  if (Array.isArray(one.edges)) {
    for (const pair of one.edges as unknown[]) {
      let from = "";
      let to = "";
      if (Array.isArray(pair) && pair.length === 2) {
        from = String(pair[0]).toLowerCase();
        to = String(pair[1]).toLowerCase();
      } else if (pair && typeof pair === "object") {
        /* some free models answer {"from":"a","to":"b"} — that is the same edge */
        const edge = pair as Record<string, unknown>;
        from = String(edge.from ?? edge.source ?? edge.a ?? "").toLowerCase();
        to = String(edge.to ?? edge.target ?? edge.b ?? "").toLowerCase();
      } else {
        continue;
      }
      if (!used.has(from) || !used.has(to) || from === to) continue;
      const key = `${from}>${to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const label = Array.isArray(pair) && typeof pair[2] === "string" ? String(pair[2]).slice(0, 24) : typeof (pair as Record<string, unknown>)?.label === "string" ? String((pair as Record<string, unknown>).label).slice(0, 24) : undefined;
      edges.push(label ? [from, to, label] : [from, to]);
    }
  }
  /* A free model often returns the boxes and forgets the arrows. The order it gave us is the map:
     chain the nodes the way it listed them, stage by stage, so the drawing is never a pile. */
  if (edges.length < Math.max(3, Math.floor(nodes.length / 2))) {
    const order = [...nodes].sort((a, b) => a.group - b.group || nodes.indexOf(a) - nodes.indexOf(b));
    for (let index = 1; index < order.length; index += 1) {
      const from = order[index - 1].id;
      const to = order[index].id;
      if (from !== to && !edges.some(([a, b]) => a === from && b === to)) edges.push([from, to]);
    }
  }

  /* every node in one column is not a map either: spread them over the four stages it implied */
  const distinctGroups = new Set(nodes.map((node) => node.group));
  if (distinctGroups.size < 2) nodes.forEach((node, index) => (node.group = Math.min(3, Math.floor((index * 4) / nodes.length))));

  const groups = Array.isArray(one.groups)
    ? (one.groups as unknown[]).map((item) => text(item, 40)).filter(Boolean).slice(0, 4)
    : [];
  return {
    title: text(one.title, 160) || "Map",
    summary: text(one.summary, 300),
    groups: groups.length ? groups : ["Start", "Foundations", "Build", "Apply"],
    nodes,
    edges,
  };
}

/** The last simple ask: one line per thing to learn. We place them in the four columns ourselves.
 *
 *  A weak free model often answers with its own plan ("We need to produce 7 lines…") instead of the
 *  list. That is not a map, so the lines are held to the format that was asked for — label | note,
 *  nothing about lines, words or prompts — and if the answer does not pass, the real path is drawn
 *  instead. A thin honest map beats a full nonsense one. */
function mapFromLines(raw: string, title: string): LearningMap | null {
  const meta = /\b(line|lines|label|labels|word|words|format|json|darija|prompt|output|reply|list|list\b)/i;
  const thinking = /^(we |let'?s|here|sure|okay|ok\b|i |note|each|so |the following|these|below|suggest|maybe|first,)/i;
  const rows = raw
    .split("\n")
    .map((line) => line.replace(/^\s*[-*\d.]+[).]?\s*/, "").replace(/^["“]|["”]$/g, "").trim())
    .filter((line) => line.length > 3 && line.length < 160 && !/^```/.test(line))
    .filter((line) => line.includes("|"))
    .filter((line) => !meta.test(line) && !thinking.test(line));
  if (rows.length < 5) return null;
  const size = Math.ceil(rows.length / 4);
  const nodes: MapNode[] = [];
  const edges: [string, string][] = [];
  rows.slice(0, 10).forEach((row, index) => {
    const [label, note] = row.split("|").map((part) => part.trim());
    if (!label) return;
    const id = `n${index + 1}`;
    nodes.push({ id, label: label.slice(0, 60), note: (note ?? "").slice(0, 110), group: Math.min(3, Math.floor(index / size)) });
    if (index > 0) edges.push([`n${index}`, `n${index + 1}`]);
  });
  if (nodes.length < 5) return null;
  return {
    title,
    summary: "The pieces, in the order they lean on each other.",
    groups: ["Start", "Foundations", "Build", "Apply"],
    nodes,
    edges,
  };
}

/** A real map of the path around the step — no invention: these are the actual titles, in order. */
export function mapFromPath(input: { topic: string; stage: string; before: string[]; after: string[]; note?: string }): LearningMap {
  const nodes: MapNode[] = [];
  const edges: [string, string][] = [];
  const add = (label: string, note: string, group: number) => {
    const id = `n${nodes.length + 1}`;
    nodes.push({ id, label: label.slice(0, 60), note: note.slice(0, 120), group });
    if (nodes.length > 1) edges.push([nodes[nodes.length - 2].id, id]);
    return id;
  };
  for (const title of input.before.slice(-2)) add(title, "you pass through this first", 0);
  if (!input.before.length) add(input.stage || "Where this starts", "the stage you are in", 0);
  add(input.topic, input.note?.slice(0, 100) || "the step you opened", 1);
  for (const title of input.after.slice(0, 2)) add(title, "this comes next", 2);
  add("Build one small thing", "use it on your own project the same day", 3);
  return {
    title: `${input.topic} — around you`,
    summary: "The step inside the path you already have. Drawn from your own plan, nothing invented.",
    groups: ["Before", "This step", "After", "Apply"],
    nodes,
    edges,
  };
}

/** The map, or the real path around the step when the free models do not answer. */
export async function buildMap(input: {
  goal: string;
  topic: string;
  level?: string;
  sectionHeadings?: string[];
  stage?: string;
  before?: string[];
  after?: string[];
  note?: string;
}): Promise<{ map: LearningMap; model: string; drawn: "model" | "list" | "path" }> {
  const ask =
    `GOAL: ${input.goal.slice(0, 300)}\n` +
    `THE STEP THEY ARE ON: ${input.topic.slice(0, 200)}\n` +
    `THEIR LEVEL: ${input.level ?? "beginner"}\n` +
    "Draw the map for THIS step. JSON only.";

  /* Each attempt stands on its own: a free model that throws must not skip the easier ask after
     it — that is how a visitor ends up with an empty sheet while a simpler question would work. */
  const attempts: { ask: () => Promise<string | null>; shape: (raw: string) => LearningMap | null; model: () => string }[] = [
    {
      ask: async () => {
        const done = await routeChatComplete("auto", [
          { role: "system", content: BRIEF },
          { role: "user", content: ask },
        ], { temperature: 0.4, maxTokens: 1_400, signal: AbortSignal.timeout(32_000) });
        return done.content;
      },
      shape,
      model: () => "auto",
    },
  ];

  for (const attempt of attempts) {
    try {
      const raw = await attempt.ask();
      const map = raw ? attempt.shape(raw) : null;
      if (map) return { map, model: attempt.model(), drawn: "model" };
    } catch {
      /* next attempt */
    }
  }

  /* a JSON object is hard for the weakest free models; a list of lines is not */
  try {
    const simple = await routeChatComplete("auto", [
      {
        role: "system",
        content:
          "You list what someone must learn, in order. Reply with 6 to 8 lines and nothing else. Each line: label (max 4 words) | what you do with it (max 10 words). " +
          "No numbering, no intro, no closing line, no JSON. Write in the language of the request; Latin letters only for a Latin-script request.",
      },
      {
        role: "user",
        content: `What must someone learn for this, in order?\nGOAL: ${input.goal.slice(0, 200)}\nSTEP: ${input.topic.slice(0, 160)}\nLEARNER'S LANGUAGE: ${/\b(bghit|baghi|bghina|nweli|kifach|chno|dyal)\b/i.test(input.goal) ? "Latin-script Moroccan Darija" : "the language of the goal"}`,
      },
    ], { temperature: 0.4, maxTokens: 900, signal: AbortSignal.timeout(30_000) });
    const listed = mapFromLines(simple.content, input.topic);
    if (listed) return { map: listed, model: simple.model, drawn: "list" };
  } catch {
    /* fall through to the real path */
  }

  return {
    map: mapFromPath({ topic: input.topic, stage: input.stage ?? "", before: input.before ?? [], after: input.after ?? [], note: input.note }),
    model: "none",
    drawn: "path",
  };
}
