import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { runJs, runText, staticCheck } from "@/sandbox/js";

/* /api/sandbox — run a snippet of JavaScript and hand back everything it did.

   This is what makes an agent's claim checkable: the same route the /sandbox page uses, and the
   same one the agent's own `run_code` tool uses. No network, no disk, no environment, 4 seconds.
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

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!allow(user.id)) return NextResponse.json({ error: "Slow down: 30 runs a minute." }, { status: 429 });

  let body: { code?: string; args?: unknown; timeoutMs?: number } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  const problem = staticCheck(code);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const result = await runJs(code, { args: body.args, timeoutMs: Math.min(8_000, Math.max(500, Number(body.timeoutMs) || 4_000)) });
  return NextResponse.json({ ...result, text: runText(result) });
}
