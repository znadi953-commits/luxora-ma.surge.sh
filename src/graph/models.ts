import { routeChatComplete } from "@/router/engine";
import type { Model, ModelCall, ModelReply } from "@/graph/types";

/* Two models behind one interface.

   `routerModel` is the production one: the studio's free router, Auto chain, no key of its own —
   the same call the agent at /api/agent already makes, so the graph inherits the fallbacks, the
   cooldowns and the measurement instead of growing a second way to talk to a model.

   `scriptedModel` is for the tests and for the "dry run" switch in the UI: it answers each prompt
   with a valid, deterministic reply, so the graph's mechanics (cycles, interrupts, checkpoints,
   resume) can be exercised without spending a token. A dry run is labelled as one everywhere it
   appears — it proves the wiring, never the quality. */

function tokensOf(text: string): number {
  return Math.ceil(text.length / 4);
}

export function routerModel(): Model {
  return async (call: ModelCall, signal?: AbortSignal): Promise<ModelReply> => {
    const completion = await routeChatComplete("auto", call.messages, {
      temperature: call.temperature ?? 0.3,
      maxTokens: call.maxTokens ?? 900,
      signal: signal ?? AbortSignal.timeout(90_000),
    });
    return {
      text: completion.content,
      provider: completion.provider,
      model: completion.model,
      tokens: tokensOf(completion.content),
    };
  };
}

/** What the graph asks for, recognised from the node's own system prompt. */
type Role = "plan" | "worker" | "critique" | "compress" | "write" | "other";

function roleOf(system: string): Role {
  if (/You plan work/i.test(system)) return "plan";
  if (/You are the WORKER/i.test(system)) return "worker";
  if (/You are the CRITIC/i.test(system)) return "critique";
  if (/You compress research/i.test(system)) return "compress";
  if (/You write the final answer/i.test(system)) return "write";
  return "other";
}

const SCRIPTED_DRAFT = [
  "Zin Agent — dry run draft.",
  "",
  "1. What was asked, restated in one line so it can be checked.",
  "2. The three things that decide it, each with the number or the name that settles it.",
  "3. The exact next action, written as an instruction somebody can follow today.",
  "",
  "This draft exists to exercise the graph (worker → critic → approval → writer), not to be a good",
  "answer: a dry run calls no model. Switch the run to live to get the real one.",
].join("\n");

export function scriptedModel(options: { reviseFirst?: boolean } = {}): Model {
  let workerTurns = 0;
  return async (call) => {
    const system = call.messages.find((message) => message.role === "system")?.content ?? "";
    const role = roleOf(system);
    workerTurns += role === "worker" ? 1 : 0;

    let text = "";
    if (role === "plan") {
      text = JSON.stringify({
        steps: ["Restate the goal", "Collect what is missing", "Write the artefact", "Check it against the goal"],
        research: true,
        note: "dry run: a fixed plan",
      });
    } else if (role === "worker") {
      text = JSON.stringify({ action: "draft", draft: `${SCRIPTED_DRAFT}\n\n(worker turn ${workerTurns})` });
    } else if (role === "critique") {
      const revise = options.reviseFirst && workerTurns <= 1;
      text = JSON.stringify({
        score: revise ? 62 : 84,
        verdict: revise ? "revise" : "ship",
        issues: revise ? ["name the number that decides it", "cut the second paragraph"] : [],
      });
    } else if (role === "compress") {
      text = "We know the shape of the answer and the order of the steps. Missing: the one figure that would make it decisive.";
    } else if (role === "write") {
      text = "Dry run answer.\n\nThe graph ran end to end: plan, work, critique, approval, write. Every node was checkpointed, so this run can be read back from its saved checkpoint and resumed from the node where it stopped.\n\nA live run replaces this text with the model's own.";
    } else {
      text = "ok";
    }

    return { text, provider: "scripted", model: "dry-run", tokens: tokensOf(text) };
  };
}
