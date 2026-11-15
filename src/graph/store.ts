import { dbConfigured, ensureSchema, one, query, t } from "@/db";
import type { Version } from "@/graph/loop";
import type { Checkpoint, Checkpointer, GraphState, RunStatus, ThreadSummary } from "@/graph/types";

/* Where a run lives between nodes.

   Two checkpointers, one interface. Postgres is the real one: one row per thread, the whole state
   in jsonb, rewritten after every node, so a run can be resumed by another instance or another
   day. The in-memory one exists for the cases where the database is not configured (a fresh clone,
   the tests) and it says so rather than failing a page nobody can fix.

   `owner` is the device id or the account id — a run is readable by whoever started it, and a
   thread id guessed by somebody else returns nothing (not a 403 leak, just nothing).
*/

type Row = {
  id: string;
  owner: string;
  goal: string;
  status: string;
  state: GraphState | string;
  trace: unknown;
  next: string;
  step: number;
  started_at: string | number;
  ms: number;
  tokens: number;
  pending: unknown;
  error: string;
  updated_at: string;
};

const STATUSES: RunStatus[] = ["running", "done", "interrupted", "failed", "stopped"];

function statusOf(value: string): RunStatus {
  return (STATUSES as string[]).includes(value) ? (value as RunStatus) : "failed";
}

function json<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}

function shape(row: Row): Checkpoint {
  return {
    threadId: row.id,
    owner: row.owner,
    goal: row.goal,
    status: statusOf(row.status),
    state: json<GraphState>(row.state, {}),
    trace: json<Checkpoint["trace"]>(row.trace, []),
    next: row.next,
    step: Number(row.step) || 0,
    startedAt: Number(row.started_at) || Date.now(),
    ms: Number(row.ms) || 0,
    tokens: Number(row.tokens) || 0,
    ...(row.pending ? { pending: json<NonNullable<Checkpoint["pending"]>>(row.pending, undefined as never) } : {}),
    ...(row.error ? { error: row.error } : {}),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/* ---------------------------------------------------------------- the real store */

export function postgresCheckpointer(): Checkpointer {
  return {
    async save(checkpoint) {
      await ensureSchema();
      await query(
        `insert into ${t("graph_threads")} (id, owner, goal, status, state, trace, next, step, started_at, ms, tokens, pending, error, updated_at)
         values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9, $10, $11, $12::jsonb, $13, now())
         on conflict (id) do update set
           status = excluded.status,
           state = excluded.state,
           trace = excluded.trace,
           next = excluded.next,
           step = excluded.step,
           ms = excluded.ms,
           tokens = excluded.tokens,
           pending = excluded.pending,
           error = excluded.error,
           updated_at = now()`,
        [
          checkpoint.threadId,
          checkpoint.owner,
          checkpoint.goal.slice(0, 400),
          checkpoint.status,
          JSON.stringify(checkpoint.state).slice(0, 400_000),
          JSON.stringify(checkpoint.trace.slice(-60)).slice(0, 400_000),
          checkpoint.next,
          checkpoint.step,
          checkpoint.startedAt,
          checkpoint.ms,
          checkpoint.tokens,
          checkpoint.pending ? JSON.stringify(checkpoint.pending) : null,
          checkpoint.error ?? "",
        ],
      );
    },
    async load(threadId, owner) {
      await ensureSchema();
      const row = owner
        ? await one<Row>(`select * from ${t("graph_threads")} where id = $1 and owner = $2`, [threadId, owner])
        : await one<Row>(`select * from ${t("graph_threads")} where id = $1`, [threadId]);
      return row ? shape(row) : null;
    },
    async list(owner, limit = 20) {
      await ensureSchema();
      const rows = await query<Row>(
        `select id, owner, goal, status, state, trace, next, step, started_at, ms, tokens, pending, error, updated_at
         from ${t("graph_threads")} where owner = $1 order by updated_at desc limit $2`,
        [owner, Math.min(50, Math.max(1, limit))],
      );
      return rows.map(
        (row): ThreadSummary => ({
          threadId: row.id,
          goal: row.goal,
          status: statusOf(row.status),
          step: Number(row.step) || 0,
          ms: Number(row.ms) || 0,
          tokens: Number(row.tokens) || 0,
          updatedAt: new Date(row.updated_at).toISOString(),
        }),
      );
    },
    async clear(owner) {
      await ensureSchema();
      const rows = await query<{ id: string }>(`delete from ${t("graph_threads")} where owner = $1 returning id`, [owner]);
      return rows.length;
    },
  };
}

/* ---------------------------------------------------------------- the fallback */

const memory = new Map<string, Checkpoint>();

export function memoryCheckpointer(): Checkpointer {
  return {
    async save(checkpoint) {
      memory.set(checkpoint.threadId, JSON.parse(JSON.stringify(checkpoint)) as Checkpoint);
    },
    async load(threadId, owner) {
      const found = memory.get(threadId);
      if (!found) return null;
      if (owner && found.owner !== owner) return null;
      return JSON.parse(JSON.stringify(found)) as Checkpoint;
    },
    async list(owner, limit = 20) {
      return [...memory.values()]
        .filter((checkpoint) => checkpoint.owner === owner)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, limit)
        .map((checkpoint) => ({
          threadId: checkpoint.threadId,
          goal: checkpoint.goal,
          status: checkpoint.status,
          step: checkpoint.step,
          ms: checkpoint.ms,
          tokens: checkpoint.tokens,
          updatedAt: checkpoint.updatedAt,
        }));
    },
    async clear(owner) {
      let removed = 0;
      for (const [id, checkpoint] of memory) {
        if (checkpoint.owner === owner) {
          memory.delete(id);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

let singleton: Checkpointer | null = null;

/** The store the app uses: Postgres when it is configured, memory when it is not. */
export function checkpointer(): Checkpointer {
  singleton ??= dbConfigured() ? postgresCheckpointer() : memoryCheckpointer();
  return singleton;
}

export function checkpointStoreKind(): "postgres" | "memory" {
  return dbConfigured() ? "postgres" : "memory";
}


/* ---------------------------------------------------------------- the prompt registry

   T148 keeps every prompt version the coach writes, with the pass rate it earned, so a rollback is
   a database fact rather than a story. Same two stores as the checkpointer: Postgres when it is
   configured, memory when it is not. Rows are keyed by (owner, worker, version), so a rewrite that
   lands twice updates instead of duplicating.
*/

type PromptRow = {
  owner: string;
  worker: string;
  version: number;
  prompt: string;
  runs: number;
  passes: number;
  status: string;
  parent: number | null;
  delta: number;
  created_at?: string;
};

export type PromptStore = {
  save: (owner: string, version: Version) => Promise<void>;
  list: (owner: string, limit?: number) => Promise<Version[]>;
  clear: (owner: string) => Promise<number>;
};

const promptMemory = new Map<string, Version[]>();

function promptKey(owner: string) {
  return owner;
}

export function promptStore(): PromptStore {
  if (!dbConfigured()) {
    return {
      async save(owner, version) {
        const own = promptMemory.get(promptKey(owner)) ?? [];
        const index = own.findIndex((entry) => entry.worker === version.worker && entry.version === version.version);
        if (index >= 0) own[index] = version;
        else own.push(version);
        promptMemory.set(promptKey(owner), own.slice(-400));
      },
      async list(owner) {
        return [...(promptMemory.get(promptKey(owner)) ?? [])];
      },
      async clear(owner) {
        const had = promptMemory.get(promptKey(owner))?.length ?? 0;
        promptMemory.delete(promptKey(owner));
        return had;
      },
    };
  }
  return {
    async save(owner, version) {
      await ensureSchema();
      await query(
        `insert into ${t("graph_prompts")} (id, owner, worker, version, prompt, runs, passes, status, parent, delta, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now(), now())
         on conflict (owner, worker, version) do update set
           prompt = excluded.prompt,
           runs = excluded.runs,
           passes = excluded.passes,
           status = excluded.status,
           delta = excluded.delta,
           updated_at = now()`,
        [
          `${owner}:${version.worker}:${version.version}`.slice(0, 300),
          owner,
          version.worker,
          version.version,
          version.prompt.slice(0, 2000),
          version.runs,
          version.passes,
          version.status,
          version.parent ?? null,
          version.delta,
        ],
      );
    },
    async list(owner, limit = 400) {
      await ensureSchema();
      const rows = await query<PromptRow>(
        `select owner, worker, version, prompt, runs, passes, status, parent, delta
         from ${t("graph_prompts")} where owner = $1 order by worker, version limit $2`,
        [owner, Math.min(600, Math.max(1, limit))],
      );
      return rows.map((row): Version => ({
        worker: row.worker,
        version: Number(row.version) || 0,
        prompt: row.prompt,
        runs: Number(row.runs) || 0,
        passes: Number(row.passes) || 0,
        status: row.status === "challenger" ? "challenger" : row.status === "rolled_back" ? "rolled_back" : "incumbent",
        ...(row.parent === null || row.parent === undefined ? {} : { parent: Number(row.parent) }),
        delta: Number(row.delta) || 0,
      }));
    },
    async clear(owner) {
      await ensureSchema();
      const rows = await query<{ id: string }>(`delete from ${t("graph_prompts")} where owner = $1 returning id`, [owner]);
      return rows.length;
    },
  };
}
