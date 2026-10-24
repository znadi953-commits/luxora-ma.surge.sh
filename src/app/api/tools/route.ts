import { unauthorized, userFromRequest } from "@/auth/current";
import { runShell } from "@/tools/run";

/* Linux Tools: one endpoint, one command per call. Free — every runner is a couple of public
   requests — but rate-limited per account so nobody turns it into a crawler. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 10 * 60_000;
const LIMIT = 40;
const hits = new Map<string, number[]>();

function allow(userId: string): { ok: boolean; left: number; resetIn: number } {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(userId, recent);
    return { ok: false, left: 0, resetIn: Math.ceil((WINDOW_MS - (now - recent[0])) / 60_000) };
  }
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) {
    for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  }
  return { ok: true, left: LIMIT - recent.length, resetIn: 0 };
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (user.banned) return Response.json({ error: "This account is on hold." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { cmd?: unknown };
  const cmd = typeof body.cmd === "string" ? body.cmd.trim().slice(0, 500) : "";
  if (!cmd) return Response.json({ error: "Type a command — help lists them all." }, { status: 400 });

  const gate = allow(user.id);
  if (!gate.ok) {
    return Response.json(
      { error: `Slow down — 40 runs per 10 minutes. Try again in ${gate.resetIn} min.`, code: "rate" },
      { status: 429 },
    );
  }

  try {
    const run = await runShell(cmd);
    return Response.json({ run, left: gate.left }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return Response.json(
      {
        run: {
          tool: "error",
          title: cmd,
          ms: 0,
          lines: [{ k: "err", text: error instanceof Error ? error.message : String(error) }],
        },
      },
      { status: 200 },
    );
  }
}
