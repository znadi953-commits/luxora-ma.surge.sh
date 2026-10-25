/* A team of agents, the serverless slice of Paperclip (github.com/paperclipai/paperclip, MIT):
   Paperclip runs a company of agents on a long-lived Node server with its own database and
   workers — none of that fits a 300-second serverless function. What does fit, and is the useful
   half, is its core move: give the SAME goal to several specialists at once instead of asking one
   model one broad question, then let a manager weigh what came back.

   So `runTeam` fans a task out to 2–3 lenses in parallel (each one a normal, free router call),
   and the agent — the manager — writes the answer from their notes. */

import { routeChatComplete, type ChatMessage } from "@/router/engine";

export type Lens = { id: string; label: string; brief: string };

/** The specialists. Each one is told to bring something the others cannot. */
export const LENSES: Lens[] = [
  {
    id: "analyst",
    label: "Analyst",
    brief:
      "You are the ANALYST of a small team. Break the goal into the facts that matter and the numbers that decide it: size, cost, time, risks, what would have to be true for it to work. Give the real answer with concrete figures and named sources when you know them; say plainly when you are estimating. No filler, no restating the goal, at most 12 short lines.",
  },
  {
    id: "builder",
    label: "Builder",
    brief:
      "You are the BUILDER of a small team. Turn the goal into the actual thing: the steps, the structure, the exact texts, code, prompt, list or plan somebody can run tomorrow. Be specific and complete enough to be used as it is (a real outline with real headings, a real prompt, real copy, real commands). No theory, at most 14 short lines.",
  },
  {
    id: "critic",
    label: "Critic",
    brief:
      "You are the CRITIC of a small team. Find what will break: the wrong assumptions, the hidden cost, the legal or platform problem, the reason this fails in Morocco or on a small budget, and the one change that would make the biggest difference. Be blunt and concrete; never invent a law, a price or a statistic. At most 10 short lines.",
  },
];

/** Every specialist gets the same language rule: the notes are reused in the answer. */
const LANGUAGE_RULE =
  "\n\nLANGUAGE: write in the exact language and script of the goal. Darija in Latin letters (kidayr, 3afak) stays Darija in Latin letters — do not switch to Arabic script, French or English. No preamble, no apology, no restating the goal.";

export type TeamNote = { lens: string; label: string; text: string; provider: string; model: string; ms: number; failed?: string };

export type TeamResult = { notes: TeamNote[]; errors: string[] };

function pick(asked: string | undefined): Lens[] {
  if (!asked) return LENSES;
  const wanted = asked
    .toLowerCase()
    .split(/[,\s]+/)
    .filter(Boolean);
  const chosen = LENSES.filter((lens) => wanted.some((word) => lens.id.startsWith(word) || lens.label.toLowerCase().startsWith(word)));
  return chosen.length ? chosen.slice(0, 3) : LENSES;
}

/** Ask each specialist the same goal, in parallel; one failure never sinks the others. */
export async function runTeam(task: string, cells: string | undefined, signal?: AbortSignal): Promise<TeamResult> {
  const lenses = pick(cells);
  const notes: TeamNote[] = [];
  const errors: string[] = [];
  const results = await Promise.all(
    lenses.map(async (lens) => {
      const startedAt = Date.now();
      const messages: ChatMessage[] = [
        { role: "system", content: `${lens.brief}${LANGUAGE_RULE}` },
        { role: "user", content: `GOAL (from the user, who may write in Darija, Arabic, French or English):\n${task}` },
      ];
      try {
        const reply = await routeChatComplete("auto", messages, { temperature: 0.5, signal });
        return { lens, reply, ms: Date.now() - startedAt };
      } catch (error) {
        return { lens, error: error instanceof Error ? error.message : String(error), ms: Date.now() - startedAt };
      }
    }),
  );
  for (const result of results) {
    if ("error" in result && result.error) {
      errors.push(`${result.lens.label}: ${result.error}`);
      notes.push({ lens: result.lens.id, label: result.lens.label, text: "", provider: "", model: "", ms: result.ms, failed: result.error });
      continue;
    }
    if (!("reply" in result) || !result.reply) continue;
    notes.push({
      lens: result.lens.id,
      label: result.lens.label,
      text: result.reply.content.trim().slice(0, 4000),
      provider: result.reply.provider,
      model: result.reply.model,
      ms: result.ms,
    });
  }
  return { notes, errors };
}
