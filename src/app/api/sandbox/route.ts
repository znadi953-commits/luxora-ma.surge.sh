import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { runJs, runText, staticCheck } from "@/sandbox/js";
import { cleanName, dropSession, isName, listSessions, readSession, writeSession } from "@/sandbox/session";

/* /api/sandbox — run a snippet of JavaScript and hand back everything it did.

   This is what makes an agent's claim checkable: the same route the /sandbox page uses, and the
   same one the agent's own `run_code` tool uses. No network, no disk, no environment, 4 seconds.

   Name a session and the run keeps what it returned and the files it wrote, and the next run — a
   week later, on another device — starts with `state` and `files` already there.
   Python is not run here — the sandbox page runs it in the browser (Pyodide, WASM) so that no
   server ever executes user code it cannot contain. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const WINDOW_MS = 60_000;
const LIMIT = 30;
const hits = new Map<string, number[]>();

function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  return true;
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  return NextResponse.json({ sessions: await listSessions(user.id) });
}

export async function DELETE(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const name = new URL(request.url).searchParams.get("name") ?? "";
  return NextResponse.json({ removed: await dropSession(user.id, name) });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!allow(user.id)) return NextResponse.json({ error: "Slow down: 30 runs a minute." }, { status: 429 });

  let body: { code?: string; args?: unknown; timeoutMs?: number; session?: string; keep?: boolean } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  const problem = staticCheck(code);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const name = cleanName(typeof body.session === "string" ? body.session : "");
  const session = name && isName(name) ? await readSession(user.id, name) : null;

  const result = await runJs(code, {
    args: body.args,
    state: session?.state,
    files: session?.files,
    timeoutMs: Math.min(8_000, Math.max(500, Number(body.timeoutMs) || 4_000)),
  });

  /* a run that named a session keeps its memory — unless the caller says not to */
  let kept: { name: string; runs: number; state: string[]; files: string[] } | null = null;
  if (name && isName(name) && body.keep !== false) {
    const saved = await writeSession({ userId: user.id, name, state: result.ok ? result.next : undefined, files: result.files });
    if ("session" in saved) kept = { name: saved.session.name, runs: saved.session.runs, state: Object.keys(saved.session.state), files: Object.keys(saved.session.files) };
  }

  return NextResponse.json({ ...result, text: runText(result), session: kept, hadState: session ? Object.keys(session.state) : [] });
}
