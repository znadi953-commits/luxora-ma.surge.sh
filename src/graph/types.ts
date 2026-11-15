/* The graph runtime — a typed state machine for agents, our own code.

   The shape follows the discipline LangGraph made normal (nodes, edges, a shared state, cycles,
   checkpoints, interrupts), because that discipline is right: an agent is a program with loops, not
   a prompt. What is ours is the implementation: no dependency, no Python service, no vendor, and it
   runs in a serverless function like the rest of the studio.

   Three things it does that a `while` loop around a chat call does not:

   · every node writes a checkpoint, so a run that dies (a timeout, a closed tab, a worker restart)
     is resumed from the node it died on instead of from the beginning;
   · a node can raise an INTERRUPT, which parks the run with a question and an answer key. Nothing
     continues until a person answers — that is the human-in-the-loop step, not a modal in the UI;
   · the routing between nodes is a function of the state, so the same graph can cycle (worker →
     critic → worker) with a visit budget, and the trace says exactly which path was taken.

   The model is injected (`Model`), not imported: the production graph calls the studio's free
   router, and the tests drive the same graph with a scripted model — no network, no tokens.
*/

import type { ChatMessage } from "@/router/engine";

export const END = "__end__" as const;

export type GraphState = Record<string, unknown>;

export type RunStatus = "running" | "done" | "interrupted" | "failed" | "stopped";

/* ---------------------------------------------------------------- what a node can say */

export type ToolCallRecord = {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
  summary: string;
  tokens: number;
};

export type InterruptSpec = {
  /** stable key of the question — the answer is filed under it, so a stale answer is refused */
  key: string;
  question: string;
  options: string[];
  /** what the person should read before answering (the draft, the plan, the spend) */
  detail?: string;
};

export type NodeOut<St extends GraphState> = {
  /** partial state, merged into the run's state */
  state?: Partial<St>;
  /** where to go instead of what the edge function would decide */
  goto?: string;
  /** park the run and wait for a person */
  interrupt?: InterruptSpec;
  /** one line for the trace */
  note?: string;
  tools?: ToolCallRecord[];
  tokens?: number;
  model?: string;
};

export type NodeCtx<St extends GraphState> = {
  threadId: string;
  step: number;
  /** the state as it was when the node started */
  state: Readonly<St>;
  model: Model;
  signal?: AbortSignal;
  /** the answer to the question this node asked, when the run is being resumed */
  resume?: { key: string; answer: string };
  /** stream anything the page should see while the node is still working */
  emit: (event: GraphEvent) => void;
};

/* ---------------------------------------------------------------- events (what the page sees) */

export type GraphEvent =
  | { type: "run_start"; threadId: string; at: number; resumed: boolean }
  | { type: "node_start"; node: string; label: string; step: number; at: number }
  | { type: "node_end"; node: string; label: string; step: number; ms: number; note?: string; next: string }
  | { type: "node_error"; node: string; label: string; error: string; ms: number; willRetry: boolean }
  | { type: "tool"; node: string; call: ToolCallRecord }
  | { type: "thinking"; node: string; text: string }
  | { type: "interrupt"; node: string; key: string; question: string; options: string[]; detail?: string }
  | { type: "checkpoint"; threadId: string; node: string; step: number }
  /* ---- the loop's own events (T148): a task, a rubric grade, a prompt version ---- */
  | { type: "task"; task: string; worker: string; index: number; total: number; attempt: number }
  | {
      type: "grade";
      task: string;
      worker: string;
      score: number;
      pass: boolean;
      attempt: number;
      dims: { id: string; label: string; score: number; why: string }[];
    }
  | {
      type: "prompt";
      worker: string;
      version: number;
      prompt: string;
      status: "challenger" | "promoted" | "rolled_back" | "kept";
      passRate?: number;
      note?: string;
    }
  | { type: "run_end"; threadId: string; status: RunStatus; steps: number; ms: number; tokens: number; answer?: string };

/* ---------------------------------------------------------------- the graph */

export type NodeDef<St extends GraphState> = {
  label: string;
  run: (ctx: NodeCtx<St>) => Promise<NodeOut<St>>;
  /** how many times to retry after a thrown error (default 1) */
  retries?: number;
};

export type Router<St extends GraphState> = (state: St) => string;

export type GraphSpec<St extends GraphState> = {
  id: string;
  entry: string;
  nodes: Record<string, NodeDef<St>>;
  /** one router per node: read the state, name the next node (or END) */
  edges: Record<string, Router<St>>;
};

export type CompiledGraph<St extends GraphState> = GraphSpec<St>;

/* ---------------------------------------------------------------- the model */

export type ModelCall = {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
};

export type ModelReply = {
  text: string;
  provider: string;
  model: string;
  /** rough count for the ledger — characters / 4, said out loud instead of pretending to be exact */
  tokens: number;
};

export type Model = (call: ModelCall, signal?: AbortSignal) => Promise<ModelReply>;

/* ---------------------------------------------------------------- checkpoints */

export type NodeTrace = {
  node: string;
  label: string;
  ms: number;
  tokens: number;
  note?: string;
  model?: string;
  error?: string;
  tools?: ToolCallRecord[];
  at: string;
};

export type Checkpoint<St extends GraphState = GraphState> = {
  threadId: string;
  /** device id or account id — who may read it back */
  owner: string;
  goal: string;
  status: RunStatus;
  state: St;
  trace: NodeTrace[];
  /** the node to run next (END when finished) */
  next: string;
  step: number;
  startedAt: number;
  ms: number;
  tokens: number;
  pending?: InterruptSpec & { node: string };
  error?: string;
  updatedAt: string;
};

export type ThreadSummary = {
  threadId: string;
  goal: string;
  status: RunStatus;
  step: number;
  ms: number;
  tokens: number;
  updatedAt: string;
};

export type Checkpointer = {
  save: (checkpoint: Checkpoint) => Promise<void>;
  load: (threadId: string, owner?: string) => Promise<Checkpoint | null>;
  list: (owner: string, limit?: number) => Promise<ThreadSummary[]>;
  /** drop everything for one owner (a device that asks to be forgotten) */
  clear?: (owner: string) => Promise<number>;
};

export class GraphError extends Error {}
