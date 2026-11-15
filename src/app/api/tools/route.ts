import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { dropTool, listDynamic, makeTool, runDynamic } from "@/agent/dynamic";

/* /api/tools — the tools the agent wrote for this account, kept in the database.

   They are ordinary rows: list them, run one by hand, or delete it. A created tool is only stored
   after it passed its own test (see src/agent/dynamic.ts), so what is listed here is what works. */

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const tools = await listDynamic(user.id);
  return NextResponse.json({
    tools: tools.map((tool) => ({ id: tool.id, name: tool.name, description: tool.description, params: tool.params, uses: tool.uses, at: tool.created_at, chars: tool.code.length })),
  });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  let body: { action?: string; name?: string; args?: Record<string, unknown>; description?: string; params?: Record<string, string>; code?: string; sample?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const name = (body.name ?? "").trim().toLowerCase();
  if (!name) return NextResponse.json({ error: "Name the tool." }, { status: 400 });

  if (body.action === "drop") return NextResponse.json({ removed: await dropTool(user.id, name) });

  /* writing a tool by hand, used by the page and by the test: the same validation and the same
     test run the agent goes through, so nothing enters the tool list untested */
  if (body.action === "create") {
    const payload = body as { description?: string; params?: Record<string, string>; code?: string; sample?: unknown };
    const made = await makeTool({
      userId: user.id,
      name: name,
      description: payload.description ?? "",
      params: payload.params ?? {},
      code: payload.code ?? "",
      sample: payload.sample ?? {},
    });
    return NextResponse.json(made, { status: made.ok ? 200 : 400 });
  }

  const tool = (await listDynamic(user.id)).find((entry) => entry.name === name);
  if (!tool) return NextResponse.json({ error: "No tool with that name." }, { status: 404 });
  /* the page promises "run one again" — with the arguments it was created with. Sending no
     arguments ran every tool with {} and printed NaN, which looked like the tool was broken. */
  let args = body.args;
  if (!args || !Object.keys(args).length) {
    try {
      const parsed = JSON.parse(tool.sample) as unknown;
      if (parsed && typeof parsed === "object") args = parsed as Record<string, unknown>;
    } catch {
      /* a sample that is not JSON: run with nothing, as before */
    }
  }
  const result = await runDynamic(tool, args ?? {}, user.id);
  return NextResponse.json({ name, ok: result.ok, summary: result.summary, text: result.forModel });
}
