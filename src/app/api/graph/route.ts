import { currentDeviceId } from "@/gallery";
import { canonicalOrigin } from "@/origin";
import { isDepartmentId, type DepartmentId } from "@/ceo/catalog";
import { routeCeoDepartment } from "@/ceo/router";
import { checkpointer, checkpointStoreKind, promptStore } from "@/graph/store";
import { buildAgentGraph, initialAgentState, studioToolRunner, type AgentState } from "@/graph/team";
import { buildLoopGraph, initialLoopState, loopSelfTest, MAX_TASKS, RUBRIC, RUBRIC_ID, type LoopState } from "@/graph/loop";
import { routerModel, scriptedModel } from "@/graph/models";
import { runGraph } from "@/graph/engine";
import { GraphError, type GraphEvent } from "@/graph/types";
import { readCookie, readJson } from "@/auth/respond";
import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, mintDeviceId, parseDeviceId } from "@/generation/device";
import { requireUser } from "@/auth/guard";
import { one } from "@/db";
import { t } from "@/db";

/* The agent team, over HTTP.

   POST  { goal, mode?, dry?, resume?: { threadId, answer, key } }  → an NDJSON stream of events
   GET   ?threads=1                                                 → this device's runs
   GET   ?threadId=…                                                → one checkpoint, whole

   The stream is the point: every node reports when it starts, what it did, which tool it called and
   where it routed next, so the page draws the run while it happens instead of waiting for a blob at
   the end. The same events are what the trace panel shows afterwards, because the checkpoint keeps
   them.

   Nothing here trusts the client: the owner of a run is the device cookie (or the account when one
   is signed in), the goal is clipped, the dry flag is explicit, and a resume must answer the
   question the checkpoint is actually asking.
*/

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET_MS = 240_000;
const MAX_STEPS = 24;
/* the loop visits more nodes per task (worker → grader → coach → worker → grader → registry), so its
   ceiling is higher — but still a ceiling: a batch of six cannot run away */
const LOOP_STEPS = 140;

function ndjson(events: GraphEvent[], extra: Record<string, unknown> = {}): Uint8Array {
  const encoder = new TextEncoder();
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n\n`);
  if (Object.keys(extra).length) lines.push(`data: ${JSON.stringify({ type: "meta", ...extra })}\n\n`);
  return encoder.encode(lines.join(""));
}

async function owner(request: Request): Promise<{ id: string; minted?: string }> {
  const account = await requireUser(request);
  if (!(account instanceof Response)) return { id: `user:${account.id}` };
  const fromCookie = parseDeviceId(readCookie(request, DEVICE_COOKIE)) ?? (await currentDeviceId());
  if (fromCookie) return { id: `device:${fromCookie}` };
  const minted = mintDeviceId();
  return { id: `device:${minted}`, minted };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const who = await owner(request);
  const store = checkpointer();
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        ...(who.minted ? { "set-cookie": `${DEVICE_COOKIE}=${who.minted}; Path=/; HttpOnly; SameSite=Lax; Max-Age=34560000` } : {}),
      },
    });

  if (url.searchParams.get("selftest")) {
    /* the loop's own claims, checked by the code that makes them — no model, no network */
    const checks = loopSelfTest();
    return json({ ok: checks.every((check) => check.pass), rubric: RUBRIC_ID, dims: RUBRIC, checks });
  }

  if (url.searchParams.get("prompts")) {
    try {
      const prompts = await promptStore().list(who.id);
      return json({ ok: true, owner: who.id, prompts });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : "the prompt registry is unavailable" }, 500);
    }
  }

  const threadId = url.searchParams.get("threadId");
  try {
    if (threadId) {
      const checkpoint = await store.load(threadId, who.id);
      if (!checkpoint) return json({ error: "no such run" }, 404);
      return json({ ok: true, store: checkpointStoreKind(), checkpoint });
    }
    const threads = await store.list(who.id, 12);
    return json({ ok: true, store: checkpointStoreKind(), owner: who.id, threads });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "the run store is unavailable" }, 500);
  }
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const who = await owner(request);
  const store = checkpointer();

  const resumeBody = body.resume && typeof body.resume === "object" ? (body.resume as Record<string, unknown>) : null;
  const kind = body.kind === "loop" ? "loop" : body.kind === "ceo" ? "ceo" : "team";
  const dry = body.dry === true;
  const goal = typeof body.goal === "string" ? body.goal.trim() : "";
  const mode = body.mode === "auto" ? "auto" : "supervised";
  const requestedDepartment = isDepartmentId(body.department) ? body.department : "auto";
  if (kind === "ceo" && !resumeBody && body.department !== undefined && body.department !== "auto" && !isDepartmentId(body.department)) {
    return new Response(JSON.stringify({ error: "unknown department; choose auto, build, design, grow, make or run" }), {
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }

  /* the live lane costs a model call per node; a signed-out visitor gets a fair share of it and no
     more. The dry run is not counted — it calls nothing. */
  const guest = who.id.startsWith("device:");
  if (guest && !dry && !resumeBody) {
    try {
      const row = await one<{ n: string }>(
        `select count(*)::text as n from ${t("graph_threads")} where owner = $1 and started_at > $2`,
        [who.id, Date.now() - 60 * 60 * 1000],
      );
      if (Number(row?.n ?? 0) >= 6) {
        return new Response(JSON.stringify({ error: "six live runs per hour without an account — dry runs are unlimited" }), {
          status: 429,
          headers: { "content-type": "application/json; charset=utf-8" },
        });
      }
    } catch {
      /* the counter is a courtesy; if the database is out, the run still goes */
    }
  }

  const brief = typeof body.brief === "string" ? body.brief.trim().slice(0, 300) : "";
  if (kind === "loop" && !resumeBody && brief.length < 3) {
    return new Response(JSON.stringify({ error: "give the loop a brief (at least 3 characters)" }), {
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }
  if ((kind === "team" || kind === "ceo") && !resumeBody && goal.length < 3) {
    return new Response(JSON.stringify({ error: "give the team a goal (at least 3 characters)" }), {
      status: 400,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }

  /* a resumed run must be the run that was started: a dry run that spent real tokens on its second
     half would be a promise broken quietly, so the flag is read back from the checkpoint. */
  let effectiveDry = dry;
  let existingDepartment: DepartmentId | undefined;
  if (resumeBody) {
    const existing = await store.load(String(resumeBody.threadId ?? ""), who.id).catch(() => null);
    if (existing && existing.state && (existing.state as { dry?: boolean }).dry === true) effectiveDry = true;
    const department = existing?.state ? (existing.state as { department?: unknown }).department : undefined;
    if (isDepartmentId(department)) existingDepartment = department;
  }
  const model = effectiveDry ? scriptedModel() : routerModel();
  const origin = await canonicalOrigin();
  const deviceId = who.id.replace(/^device:/, "");
  const userId = who.id.startsWith("user:") ? who.id.slice(5) : undefined;
  const startedAt = Date.now();

  const toolDeps = {
    runTool: studioToolRunner({
      origin,
      ...(deviceId ? { deviceId } : {}),
      ...(userId ? { userId } : {}),
      secondsLeft: () => Math.max(0, BUDGET_MS / 1000 - (Date.now() - startedAt) / 1000),
    }),
  };
  const graph = buildAgentGraph(toolDeps);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (events: GraphEvent[], extra: Record<string, unknown> = {}) => {
        try {
          controller.enqueue(ndjson(events, extra));
        } catch {
          /* the reader went away; the run continues and the checkpoint still lands */
        }
      };
      /* the first frame is the metadata the page needs before the first node finishes */
      send([], { store: checkpointStoreKind(), owner: who.id, dry: effectiveDry, mode, kind });

      const queue: GraphEvent[] = [];
      const flush = () => {
        if (!queue.length) return;
        send(queue.splice(0, queue.length));
      };
      const timer = setInterval(flush, 120);

      try {
        /* the loop: its own graph, its own state, the same engine and the same checkpointer */
        if (kind === "loop") {
          const registry = await promptStore().list(who.id).catch(() => []);
          const saved = promptStore();
          const checkpoint = await runGraph<LoopState>({
            graph: buildLoopGraph({ savePrompt: (version) => saved.save(who.id, version) }),
            input: initialLoopState({ brief: brief || "a small Moroccan coffee brand", dry: effectiveDry, size: Math.min(MAX_TASKS, Number(body.tasks) || 4), versions: registry }),
            threadId: crypto.randomUUID(),
            goal: `loop · ${brief || "a small Moroccan coffee brand"}`,
            owner: who.id,
            model,
            checkpointer: store,
            maxSteps: LOOP_STEPS,
            budgetMs: BUDGET_MS,
            signal: request.signal,
            onEvent: (event) => queue.push(event),
          });
          flush();
          send([], { checkpoint: { threadId: checkpoint.threadId, status: checkpoint.status, steps: checkpoint.step } });
          return;
        }

        let department = existingDepartment;
        let departmentMode = resumeBody ? "reprise" : "";
        let departmentProvider = "";
        let departmentModel = "";
        let routeNote = "";
        if (kind === "ceo") {
          if (resumeBody && !department) throw new GraphError("this checkpoint is not a CEO department run");
          if (!resumeBody) {
            const routed = await routeCeoDepartment(goal, requestedDepartment, { dry: effectiveDry, signal: request.signal });
            department = routed.id;
            departmentMode = routed.mode;
            departmentProvider = routed.provider ?? "";
            departmentModel = routed.model ?? "";
            routeNote = routed.note ?? "";
          }
          send([], { department, departmentMode, departmentProvider, departmentModel, routeNote });
        }
        const activeGraph = kind === "ceo" && department ? buildAgentGraph({ ...toolDeps, department }) : graph;

        const checkpoint = await runGraph<AgentState>({
          graph: activeGraph,
          ...(resumeBody
            ? {
                threadId: String(resumeBody.threadId ?? ""),
                goal: "",
                input: undefined,
                resume: {
                  threadId: String(resumeBody.threadId ?? ""),
                  answer: String(resumeBody.answer ?? ""),
                  ...(typeof resumeBody.key === "string" ? { key: resumeBody.key } : {}),
                },
              }
            : { input: initialAgentState({ goal, mode, dry, ...(department ? { department } : {}) }), threadId: crypto.randomUUID(), goal }),
          owner: who.id,
          model,
          checkpointer: store,
          maxSteps: MAX_STEPS,
          budgetMs: BUDGET_MS,
          signal: request.signal,
          onEvent: (event) => queue.push(event),
        });
        flush();
        send([], { checkpoint: { threadId: checkpoint.threadId, status: checkpoint.status, steps: checkpoint.step } });
      } catch (error) {
        flush();
        const message = error instanceof GraphError ? error.message : error instanceof Error ? error.message : "the run failed";
        send([{ type: "run_end", threadId: String(resumeBody?.threadId ?? ""), status: "failed", steps: 0, ms: Date.now() - startedAt, tokens: 0 }], { error: message });
      } finally {
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  const headers: Record<string, string> = {
    "content-type": "application/x-ndjson; charset=utf-8",
    "cache-control": "no-store, no-transform",
    "x-accel-buffering": "no",
  };
  if (who.minted) {
    headers["set-cookie"] = `${DEVICE_COOKIE}=${who.minted}; ${Object.entries(DEVICE_COOKIE_OPTIONS)
      .map(([key, value]) => `${key === "httpOnly" ? "HttpOnly" : key === "sameSite" ? "SameSite" : key === "maxAge" ? "Max-Age" : key === "path" ? "Path" : key === "secure" ? "Secure" : key}=${value}`)
      .filter((part) => !part.endsWith("=undefined") && !part.endsWith("=false"))
      .join("; ")}`;
  }
  return new Response(stream, { headers });
}
