import { routeChatComplete, type ChatMessage } from "@/router/engine";

/* One face, a room of hands.

   What people want from "an AI team" is not four chatbots in a grid: it is one answer
   that is right. So the work happens behind a single face — three specialists think in
   parallel, each on a different free model (so a mistake in one model's blind spot is
   caught by another), a fixer reconciles them, and then the visible agent, with its 33
   real tools and the account's own notes, writes the one answer.

   Nothing is hidden: every member's model, time and note is streamed to the page, so
   the single face is backed by a trace you can open. That trace is the difference
   between a claim and a proof. */

export type RoleId = "analyst" | "builder" | "critic" | "fixer";

export type Member = {
  id: RoleId;
  label: string;
  /** what this member is for, in five words */
  mission: string;
  /** the models tried, best first — the first one that answers wins */
  ladder: string[];
  status: "wait" | "work" | "ok" | "fail";
  model?: string;
  provider?: string;
  ms?: number;
  note?: string;
  error?: string;
  tries?: number;
};

type Brief = { id: RoleId; label: string; mission: string; ladder: string[]; brief: string };

const LANGUAGE =
  "\n\nLANGUAGE: answer in the exact language and script of the goal. Darija in Latin letters stays Darija in Latin letters. No preamble, no restating the goal, no apologies.";

const BRIEFS: Brief[] = [
  {
    id: "analyst",
    label: "Analyst",
    mission: "facts, numbers, the real constraint",
    ladder: ["gemini-3.5-flash", "gemini-3-flash-preview", "auto"],
    brief:
      "You are the ANALYST of a small studio. Give the facts that decide this: the numbers, the cost, the time, the risk, the thing that will actually block it. Use the account's own material when it is given. Say plainly when you are estimating. At most 10 short lines.",
  },
  {
    id: "builder",
    label: "Builder",
    mission: "the exact thing to run",
    ladder: ["openai/gpt-oss-120b", "gpt-oss-120b", "gemini-3.5-flash-lite", "auto"],
    brief:
      "You are the BUILDER. Turn the goal into the exact artefact: the steps, the structure, the texts, the code, the prompt, the list — complete enough that somebody could use it as it is tomorrow. No theory. At most 12 short lines.",
  },
  {
    id: "critic",
    label: "Critic",
    mission: "what breaks, in Morocco, on a budget",
    ladder: ["gpt-oss-120b", "qwen/qwen3.8-27b", "gemini-3.5-flash-lite", "auto"],
    brief:
      "You are the CRITIC. Name what will break: the wrong assumption, the hidden cost, the platform or legal problem, the reason this fails for this user in this market. Never invent a law, a price or a statistic. End with the single change that would matter most. At most 8 short lines.",
  },
];

const FIXER: Brief = {
  id: "fixer",
  label: "Fixer",
  mission: "reconciles the three notes",
  ladder: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "auto"],
  brief:
    "You are the FIXER of a small studio. You get three notes on the same goal, written without seeing each other. Remove what contradicts, correct what is plainly wrong, keep the strongest concrete parts, and write ONE corrected brief: the answer, then the three moves in order, then the risks that remain. At most 14 short lines. Never invent a fact to fill a gap — write 'unknown' instead.",
};

export type RoomEvent =
  | { type: "member"; member: Member }
  | { type: "round"; round: 1 | 2 }
  | { type: "done"; members: Member[]; brief: string; models: string[]; ms: number };

/** A short note is enough for the visible agent; the page shows the whole trace. */
export type RoomResult = {
  brief: string;
  members: Member[];
  models: string[];
  repaired: boolean;
  ms: number;
  failures: string[];
};

function clip(text: string, limit = 1_400): string {
  const clean = text.replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

async function ask(brief: Brief, task: string, memory: string, signal?: AbortSignal): Promise<{ text: string; model: string; provider: string; ms: number; tries: number } | { error: string; ms: number; tries: number }> {
  const started = Date.now();
  let lastError = "";
  for (let index = 0; index < brief.ladder.length; index += 1) {
    const wanted = brief.ladder[index];
    const messages: ChatMessage[] = [
      { role: "system", content: `${brief.brief}${LANGUAGE}` },
      { role: "user", content: `${memory ? `${memory}\n\n` : ""}GOAL (from the user, who may write in Darija, Arabic, French or English):\n${task}` },
    ];
    try {
      const reply = await routeChatComplete(wanted, messages, { temperature: 0.5, maxTokens: 700, signal });
      if (reply.content.trim()) {
        return { text: reply.content.trim(), model: reply.model, provider: reply.provider, ms: Date.now() - started, tries: index + 1 };
      }
      lastError = "the model answered nothing";
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (signal?.aborted) break;
  }
  return { error: lastError || "no model answered", ms: Date.now() - started, tries: brief.ladder.length };
}

/** Runs the room. `memory` is the account's own material, already recalled. */
export async function runRoom(input: {
  task: string;
  memory?: string;
  signal?: AbortSignal;
  onEvent?: (event: RoomEvent) => void;
}): Promise<RoomResult> {
  const started = Date.now();
  const emit = input.onEvent ?? (() => undefined);
  const members: Member[] = BRIEFS.map((brief) => ({ id: brief.id, label: brief.label, mission: brief.mission, ladder: brief.ladder, status: "wait" as const }));
  const failures: string[] = [];

  emit({ type: "round", round: 1 });
  for (const member of members) emit({ type: "member", member: { ...member } });

  await Promise.all(
    BRIEFS.map(async (brief, index) => {
      members[index] = { ...members[index], status: "work" };
      emit({ type: "member", member: { ...members[index] } });
      const answer = await ask(brief, input.task, input.memory ?? "", input.signal);
      if ("error" in answer) {
        members[index] = { ...members[index], status: "fail", error: answer.error.slice(0, 200), ms: answer.ms, tries: answer.tries };
        failures.push(`${brief.label}: ${answer.error}`.slice(0, 220));
      } else {
        members[index] = {
          ...members[index],
          status: "ok",
          note: clip(answer.text),
          model: answer.model,
          provider: answer.provider,
          ms: answer.ms,
          tries: answer.tries,
        };
      }
      emit({ type: "member", member: { ...members[index] } });
    }),
  );

  const failed = members.filter((member) => member.status === "fail");
  const worked = members.filter((member) => member.status === "ok" && member.note);

  /* the fixer runs whenever somebody failed or the critic saw a real problem — the
     "they fix each other's mistakes" half of the promise, and it is visible in the trace */
  const criticFlag = /fail|break|wrong|risk|impossible|missing|خطأ|مشكل|غالط/i.test(worked.find((member) => member.id === "critic")?.note ?? "");
  const needsFix = failed.length > 0 || criticFlag || worked.length >= 2;

  let brief = "";
  let repaired = false;
  if (worked.length) {
    const notes = worked.map((member) => `### ${member.label} (${member.model ?? "?"})\n${member.note}`).join("\n\n");
    if (needsFix) {
      emit({ type: "round", round: 2 });
      const fixer: Member = { id: "fixer", label: FIXER.label, mission: FIXER.mission, ladder: FIXER.ladder, status: "work" };
      members.push(fixer);
      emit({ type: "member", member: { ...fixer } });
      const answer = await ask({ ...FIXER }, `${input.task}\n\n${notes}`, input.memory ?? "", input.signal);
      if ("error" in answer) {
        members[members.length - 1] = { ...fixer, status: "fail", error: answer.error.slice(0, 200), ms: answer.ms, tries: answer.tries };
        failures.push(`Fixer: ${answer.error}`.slice(0, 220));
        brief = notes;
      } else {
        members[members.length - 1] = {
          ...fixer,
          status: "ok",
          note: clip(answer.text, 1_800),
          model: answer.model,
          provider: answer.provider,
          ms: answer.ms,
          tries: answer.tries,
        };
        brief = answer.text;
        repaired = true;
      }
      emit({ type: "member", member: { ...members[members.length - 1] } });
    } else {
      brief = notes;
    }
  }

  const models = [...new Set(members.filter((member) => member.model).map((member) => String(member.model)))];
  const result: RoomResult = { brief, members, models, repaired, ms: Date.now() - started, failures };
  emit({ type: "done", members, brief, models, ms: result.ms });
  return result;
}

/** One flattened block for the visible agent's context: the reconciled brief plus every
 *  member's note, so it can quote a disagreement instead of hiding it. */
export function roomText(result: RoomResult): string {
  if (!result.brief && !result.members.some((member) => member.note)) return "";
  const lines = [
    `The studio's room worked this in ${(result.ms / 1000).toFixed(1)}s` + (result.models.length > 1 ? ` across ${result.models.length} models (${result.models.join(", ")})` : ""),
    result.repaired ? "A fixer reconciled the notes." : "",
    "",
    "RECONCILED BRIEF:",
    result.brief.slice(0, 2_600) || "(nothing usable)",
  ];
  const others = result.members.filter((member) => Boolean(member.note) && member.id !== "fixer");
  if (others.length) {
    lines.push("", "THE SPECIALISTS' OWN NOTES:");
    for (const member of others) lines.push(`- ${member.label} (${member.model ?? "?"}): ${(member.note ?? "").replace(/\s+/g, " ").slice(0, 420)}`);
  }
  if (result.failures.length) lines.push("", `Members that failed (say so, do not invent their part): ${result.failures.join(" | ").slice(0, 300)}`);
  return lines.join("\n");
}
