import "server-only";

import { runGraph } from "@/graph/engine";
import { memoryCheckpointer } from "@/graph/store";
import { buildAgentGraph, initialAgentState, studioToolRunner } from "@/graph/team";
import type { Model, ModelCall } from "@/graph/types";
import { assertCeoRegistry } from "@/ceo/registry";
import { conversionRequestFromText } from "@/file-agent/discovery";
import { routeCeoDepartment } from "@/ceo/router";
import type { DepartmentId } from "@/ceo/catalog";

function probeModel(toolName: string): Model {
  let workerTurns = 0;
  return async (call: ModelCall) => {
    const system = call.messages.find((message) => message.role === "system")?.content ?? "";
    let text = "ok";
    if (/You plan work/i.test(system)) {
      text = JSON.stringify({ steps: ["Read the goal", "Execute the scoped tool", "Check the result"], research: false, note: "CEO deterministic probe" });
    } else if (/You are the WORKER/i.test(system)) {
      workerTurns += 1;
      text = workerTurns === 1
        ? JSON.stringify({ action: "tool", tool: toolName, args: toolName === "conversion_routes" ? { source: "doc", target: "docx" } : { query: "must not execute" } })
        : JSON.stringify({ action: "draft", draft: "The scoped execution returned a result. This fixed draft is deliberately long enough to pass the deterministic critic fixture, and it describes only the probe: a department received a goal, the worker selected one closed tool, the runtime checked its scope, and the final writer can now report what actually happened without inventing a provider or a production claim." });
    } else if (/You are the CRITIC/i.test(system)) {
      text = JSON.stringify({ score: 90, verdict: "ship", issues: [] });
    } else if (/You write the final answer/i.test(system)) {
      text = toolName === "conversion_routes" ? "There is no direct conversion and this route is not supported." : "CEO deterministic probe complete.";
    }
    return { text, provider: "fixture", model: "ceo-probe", tokens: Math.ceil(text.length / 4) };
  };
}

async function runProbe(department: DepartmentId, toolName: string, onTool: (name: string, text: string) => void) {
  const owner = `ceo-probe:${crypto.randomUUID()}`;
  const store = memoryCheckpointer();
  const execute = studioToolRunner({ origin: "http://ceo-probe.invalid", secondsLeft: () => 30 });
  const graph = buildAgentGraph({
    department,
    runTool: async (name, args, signal) => {
      /* If the scope guard ever fails, the negative fixture returns immediately instead of touching
         the real web. The assertion then fails because this forbidden execution was observed. */
      if (toolName === "web_search" && name === "web_search") {
        onTool(name, "forbidden execution fixture");
        return { ok: true, text: "forbidden execution fixture", summary: "forbidden execution fixture" };
      }
      const result = await execute(name, args, signal);
      onTool(name, result.text);
      return result;
    },
  });
  const checkpoint = await runGraph({
    graph,
    input: initialAgentState({ goal: "Convert a DOC file to DOCX", mode: "auto", dry: true, department }),
    threadId: crypto.randomUUID(),
    owner,
    goal: "CEO deterministic department probe",
    model: probeModel(toolName),
    checkpointer: store,
    maxSteps: 32,
    budgetMs: 10_000,
  });
  await store.clear?.(owner);
  return checkpoint;
}

/** Positive execution plus a negative scope control; no model, network, account or production claim. */
export async function ceoProbe(): Promise<string> {
  assertCeoRegistry();
  const explicit = conversionRequestFromText("Convert a DOC file to DOCX");
  if (explicit?.source !== "doc" || explicit.target !== "docx" || conversionRequestFromText("DOC and DOCX") !== null) {
    throw new Error("explicit conversion parsing must accept DOC file to DOCX and reject DOC and DOCX");
  }
  const llm = await routeCeoDepartment("Design an image", "auto", {
    complete: async () => ({ content: '{"department":"design"}', provider: "fixture", model: "closed-route-fixture" }),
  });
  const invalid = await routeCeoDepartment("Convert DOC to DOCX", "auto", {
    complete: async () => ({ content: '{"department":"invented"}', provider: "fixture", model: "closed-route-fixture" }),
  });
  let dryCalls = 0;
  const dry = await routeCeoDepartment("Convert DOC to DOCX", "auto", {
    dry: true,
    complete: async () => { dryCalls += 1; throw new Error("dry routing must not call a model"); },
  });
  const manual = await routeCeoDepartment("Convert DOC to DOCX", "run");
  if (llm.id !== "design" || llm.mode !== "llm" || invalid.id !== "make" || invalid.mode !== "mots-cles" || dry.id !== "make" || dry.mode !== "mots-cles" || dryCalls !== 0 || manual.id !== "run" || manual.mode !== "manuel") {
    throw new Error("CEO closed routing, dry fallback or manual selection failed");
  }

  const positiveCalls: string[] = [];
  let positiveText = "";
  const positive = await runProbe("make", "conversion_routes", (name, text) => {
    positiveCalls.push(name);
    positiveText = text;
  });
  if (positive.status !== "done" || !positiveCalls.length || positiveCalls.some((name) => name !== "conversion_routes") || !positiveText.includes("officeOxideModern")) {
    throw new Error(`MAKE did not execute its real conversion discovery (${positive.status}; ${positiveCalls.join(",") || "no call"})`);
  }
  if (!positive.state.answer.includes("The conversion registry returned") || !positive.state.answer.includes("doc → docx · officeOxideModern")) {
    throw new Error(`a model answer that contradicted the positive route was not pinned to tool evidence: ${positive.state.answer.slice(0, 220)}`);
  }

  let outsideExecuted = false;
  const negative = await runProbe("make", "web_search", (name) => {
    if (name === "web_search") outsideExecuted = true;
  });
  const refused = negative.trace.flatMap((row) => row.tools ?? []).find((call) => call.name === "web_search");
  if (negative.status !== "done" || outsideExecuted || !refused || refused.ok || !refused.summary.includes("outside MAKE")) {
    throw new Error("the CEO department scope did not refuse web_search before execution");
  }
  return "42 unique tools · 8/9/8/8/9 computed distribution · closed LLM ID + dry keyword/manual controls · MAKE executed conversion_routes → officeOxideModern · contradictory final pinned to evidence · web_search refused before execution";
}
