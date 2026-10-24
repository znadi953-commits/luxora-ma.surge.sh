import { unauthorized, userFromRequest } from "@/auth/current";
import { MAX_UPLOAD, runReaCommand, type Loaded } from "@/rea/tools";

/* The RE lab endpoint. Two shapes:
   · JSON  { cmd: "inspect https://…" }  — the server downloads the bytes
   · form  file=<upload> & cmd=inspect   — the browser sends the bytes themselves
   Either way the answer is a tool run, exactly like /api/tools, so the terminal and the agent
   read it the same way. Nothing is written to disk and no file survives the request. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const runtime = "nodejs";

const WINDOW_MS = 10 * 60_000;
const LIMIT_COMMANDS = 40;
const LIMIT_UPLOADS = 20;
const hits = new Map<string, number[]>();

function allow(userId: string, limit: number): { ok: boolean; left: number; resetIn: number } {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(userId, recent);
    return { ok: false, left: 0, resetIn: Math.ceil((WINDOW_MS - (now - recent[0])) / 60_000) };
  }
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5_000) {
    for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  }
  return { ok: true, left: limit - recent.length, resetIn: 0 };
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  if (user.banned) return Response.json({ error: "This account is on hold." }, { status: 403 });

  const type = request.headers.get("content-type") ?? "";

  if (type.includes("multipart/form-data")) {
    const gate = allow(user.id, LIMIT_UPLOADS);
    if (!gate.ok) {
      return Response.json({ error: `Slow down — ${LIMIT_UPLOADS} uploads per 10 minutes. Try again in ${gate.resetIn} min.`, code: "rate" }, { status: 429 });
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return Response.json({ error: "That upload did not arrive — try again with a smaller file." }, { status: 400 });
    }
    const file = form.get("file");
    const cmd = String(form.get("cmd") ?? "inspect").slice(0, 300);
    if (!(file instanceof File) || !file.size) {
      return Response.json({ error: "Choose a file first." }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD) {
      return Response.json({ error: `That file is ${(file.size / 1e6).toFixed(1)} MB — the upload limit is ${(MAX_UPLOAD / 1e6).toFixed(0)} MB. Use a link instead.` }, { status: 413 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const uploaded: Loaded = { name: file.name || "upload.bin", bytes, origin: "upload", contentType: file.type };
    try {
      const run = await runReaCommand(cmd, uploaded);
      return Response.json({ run, left: gate.left }, { headers: { "cache-control": "no-store" } });
    } catch (error) {
      return Response.json({ run: failure(cmd, error) }, { status: 200, headers: { "cache-control": "no-store" } });
    }
  }

  const gate = allow(user.id, LIMIT_COMMANDS);
  if (!gate.ok) {
    return Response.json({ error: `Slow down — ${LIMIT_COMMANDS} runs per 10 minutes. Try again in ${gate.resetIn} min.`, code: "rate" }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { cmd?: unknown };
  const cmd = typeof body.cmd === "string" ? body.cmd.trim().slice(0, 4_000) : "";
  if (!cmd) return Response.json({ error: "Type a command — ls lists them all." }, { status: 400 });

  try {
    const run = await runReaCommand(cmd);
    return Response.json({ run, left: gate.left }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return Response.json({ run: failure(cmd, error) }, { status: 200, headers: { "cache-control": "no-store" } });
  }
}

function failure(cmd: string, error: unknown) {
  return {
    tool: "rea",
    title: cmd,
    ms: 0,
    lines: [
      { k: "err" as const, text: error instanceof Error ? error.message : String(error) },
      { k: "text" as const, text: "Static analysis only reads bytes — if the link needs a login or is above 12 MB, download it and upload it here." },
    ],
  };
}
