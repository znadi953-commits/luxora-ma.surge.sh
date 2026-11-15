import {
  END,
  GraphError,
  type Checkpoint,
  type Checkpointer,
  type CompiledGraph,
  type GraphEvent,
  type GraphState,
  type Model,
  type NodeDef,
  type NodeTrace,
} from "@/graph/types";

/* Running a graph: one node at a time, a checkpoint after each one, and a stop condition that is
   not "hope the model stops talking".

   The loop is deliberately boring, because everything that goes wrong in an agent goes wrong here:
   a node that throws, a router that names a node that does not exist, a cycle that never closes, a
   run that takes longer than the function's budget. Each of those has one named outcome —
   stopped, failed, interrupted — instead of hanging until the platform kills the request.
*/

export type RunOptions<St extends GraphState> = {
  graph: CompiledGraph<St>;
  input?: St;
  threadId: string;
  owner: string;
  goal: string;
  model: Model;
  checkpointer: Checkpointer;
  onEvent?: (event: GraphEvent) => void;
  signal?: AbortSignal;
  /** hard ceiling on node executions — the loop guard, not a suggestion */
  maxSteps?: number;
  /** stop starting a new node after this many seconds (a serverless function has a real limit) */
  budgetMs?: number;
  /** continue a parked run: the thread id and the answer to its question */
  resume?: { threadId: string; answer: string; key?: string };
};

const DEFAULT_MAX_STEPS = 24;

function trace(partial: Partial<NodeTrace> & { node: string; label: string }): NodeTrace {
  return {
    node: partial.node,
    label: partial.label,
    ms: partial.ms ?? 0,
    tokens: partial.tokens ?? 0,
    ...(partial.note ? { note: partial.note } : {}),
    ...(partial.model ? { model: partial.model } : {}),
    ...(partial.error ? { error: partial.error } : {}),
    ...(partial.tools?.length ? { tools: partial.tools } : {}),
    at: new Date().toISOString(),
  };
}

async function wait(ms: number, signal?: AbortSignal): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

/** Keep the answer key honest: a resumed run must answer the question that was actually asked. */
function pendingOf<St extends GraphState>(checkpoint: Checkpoint<St>) {
  const pending = checkpoint.pending;
  if (!pending) throw new GraphError("this run is not waiting for an answer");
  return pending;
}

export async function runGraph<St extends GraphState>(options: RunOptions<St>): Promise<Checkpoint<St>> {
  const { graph, model, checkpointer } = options;
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  const emit = (event: GraphEvent) => {
    try {
      options.onEvent?.(event);
    } catch {
      /* a page that closed its stream must not stop the run */
    }
  };

  let checkpoint: Checkpoint<St>;
  let resume: { node: string; key: string; answer: string } | null = null;

  if (options.resume) {
    const loaded = await checkpointer.load(options.resume.threadId, options.owner);
    if (!loaded) throw new GraphError("no such run");
    const pending = pendingOf(loaded);
    if (options.resume.key && options.resume.key !== pending.key) {
      throw new GraphError("that answer belongs to a question this run is no longer asking");
    }
    const answer = options.resume.answer.trim().slice(0, 600);
    if (!answer) throw new GraphError("an answer is required to continue");
    resume = { node: pending.node, key: pending.key, answer };
    const approvals = Array.isArray(loaded.state.approvals) ? (loaded.state.approvals as unknown[]) : [];
    checkpoint = {
      ...loaded,
      status: "running",
      pending: undefined,
      state: { ...loaded.state, approvals: [...approvals, { key: pending.key, answer }].slice(-12) } as unknown as St,
      updatedAt: new Date().toISOString(),
    };
    emit({ type: "run_start", threadId: checkpoint.threadId, at: Date.now(), resumed: true });
  } else {
    if (!options.input) throw new GraphError("a run needs an input");
    if (!graph.nodes[graph.entry]) throw new GraphError(`the graph has no entry node called ${graph.entry}`);
    checkpoint = {
      threadId: options.threadId,
      owner: options.owner,
      goal: options.goal,
      status: "running",
      state: options.input,
      trace: [],
      next: graph.entry,
      step: 0,
      startedAt: Date.now(),
      ms: 0,
      tokens: 0,
      updatedAt: new Date().toISOString(),
    };
    emit({ type: "run_start", threadId: checkpoint.threadId, at: Date.now(), resumed: false });
  }

  const budgetMs = options.budgetMs;
  let stoppedFor: string | undefined;

  while (checkpoint.status === "running") {
    if (options.signal?.aborted) {
      checkpoint.status = "stopped";
      stoppedFor = "stopped by the caller";
      break;
    }
    if (checkpoint.step >= maxSteps) {
      checkpoint.status = "stopped";
      stoppedFor = `stopped after ${maxSteps} steps (loop guard)`;
      break;
    }
    if (budgetMs !== undefined && Date.now() - checkpoint.startedAt > budgetMs) {
      checkpoint.status = "stopped";
      stoppedFor = "stopped to stay inside the function budget";
      break;
    }

    const name = resume ? resume.node : checkpoint.next;
    if (name === END) {
      checkpoint.status = "done";
      break;
    }
    const def: NodeDef<St> | undefined = graph.nodes[name];
    if (!def) {
      checkpoint.status = "failed";
      checkpoint.error = `the router asked for a node that does not exist: ${name}`;
      break;
    }

    const startedAt = Date.now();
    emit({ type: "node_start", node: name, label: def.label, step: checkpoint.step, at: startedAt });

    const attempts = Math.max(0, def.retries ?? 1) + 1;
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const out = await def.run({
          threadId: checkpoint.threadId,
          step: checkpoint.step,
          state: checkpoint.state,
          model,
          signal: options.signal,
          ...(resume ? { resume: { key: resume.key, answer: resume.answer } } : {}),
          emit,
        });
        const ms = Date.now() - startedAt;

        if (out.state) checkpoint.state = { ...checkpoint.state, ...out.state };
        checkpoint.ms += ms;
        checkpoint.tokens += out.tokens ?? 0;

        if (out.interrupt) {
          checkpoint.status = "interrupted";
          checkpoint.pending = { ...out.interrupt, node: name };
          checkpoint.next = name;
          checkpoint.trace.push(trace({
            node: name,
            label: def.label,
            ms,
            tokens: out.tokens ?? 0,
            note: out.note ?? `asked: ${out.interrupt.question}`,
            model: out.model,
            tools: out.tools,
          }));
          checkpoint.updatedAt = new Date().toISOString();
          await checkpointer.save(checkpoint);
          emit({ type: "interrupt", node: name, ...out.interrupt });
          break;
        }

        const next = out.goto ?? graph.edges[name]?.(checkpoint.state) ?? END;
        checkpoint.next = next;
        checkpoint.step += 1;
        checkpoint.trace.push(trace({
          node: name,
          label: def.label,
          ms,
          tokens: out.tokens ?? 0,
          note: out.note,
          model: out.model,
          tools: out.tools,
        }));
        checkpoint.updatedAt = new Date().toISOString();
        await checkpointer.save(checkpoint);
        emit({ type: "node_end", node: name, label: def.label, step: checkpoint.step - 1, ms, note: out.note, next });
        emit({ type: "checkpoint", threadId: checkpoint.threadId, node: name, step: checkpoint.step });
        resume = null;
        lastError = null;
        break;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if (options.signal?.aborted) break;
        const willRetry = attempt < attempts;
        emit({ type: "node_error", node: name, label: def.label, error: lastError.message, ms: Date.now() - startedAt, willRetry });
        if (willRetry) await wait(250 * attempt, options.signal);
      }
    }

    if (lastError) {
      /* A node that fails is a run that failed, not a run that pretends to have an answer. The
         checkpoint keeps the state as far as it got, so the page can show what was done. */
      if (checkpoint.status === "running") {
        checkpoint.status = "failed";
        checkpoint.error = `${name}: ${lastError.message}`.slice(0, 400);
        checkpoint.trace.push(trace({ node: name, label: def.label, ms: Date.now() - startedAt, error: checkpoint.error }));
      }
      break;
    }
    if (checkpoint.status === "interrupted") break;
  }

  if (stoppedFor && !checkpoint.error) checkpoint.error = stoppedFor;
  checkpoint.updatedAt = new Date().toISOString();
  await checkpointer.save(checkpoint);
  emit({
    type: "run_end",
    threadId: checkpoint.threadId,
    status: checkpoint.status,
    steps: checkpoint.step,
    ms: checkpoint.ms,
    tokens: checkpoint.tokens,
    ...(typeof checkpoint.state.answer === "string" && checkpoint.state.answer ? { answer: checkpoint.state.answer as string } : {}),
  });
  return checkpoint;
}

/** Where a graph is: which node runs next, what ran, and what the run is waiting for. */
export function graphPosition<St extends GraphState>(graph: CompiledGraph<St>, checkpoint: Checkpoint<St>) {
  const upcoming = checkpoint.status === "running" || checkpoint.status === "interrupted" ? (checkpoint.pending?.node ?? checkpoint.next) : END;
  return {
    nodes: Object.entries(graph.nodes).map(([id, def]) => ({ id, label: def.label })),
    edges: Object.keys(graph.nodes).flatMap((id) => {
      /* the edge map is a function, so the picture is drawn from the trace paths we know are
         possible: every node can reach what it reached in a real run, plus its router's answer now */
      const from = id;
      const observed = checkpoint.trace
        .map((entry, index) => (entry.node === from ? checkpoint.trace[index + 1]?.node : undefined))
        .filter((next): next is string => Boolean(next));
      return observed.map((next) => ({ from, to: next }));
    }),
    current: upcoming === END ? null : upcoming,
  };
}
