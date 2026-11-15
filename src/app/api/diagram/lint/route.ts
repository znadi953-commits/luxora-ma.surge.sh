import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { lintMermaid } from "@/diagram/model";

/* POST /api/diagram/lint { mermaid: "flowchart TD …" }
 *
 * The same linter the generator is held to, offered on its own: paste a diagram from anywhere and
 * find out why the renderer refused it. Kept separate from /api/diagram because it needs no
 * repository and no network — it is pure text in, findings out. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { mermaid?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Send JSON: {"mermaid": "flowchart TD ..."}.' }, { status: 400 });
  }
  const text = typeof body.mermaid === "string" ? body.mermaid : "";
  if (!text.trim()) return NextResponse.json({ error: "Nothing to check — paste a diagram first." }, { status: 400 });
  if (text.length > 60_000) return NextResponse.json({ error: "That diagram is over 60,000 characters — split it." }, { status: 413 });

  const findings = lintMermaid(text);
  const errors = findings.filter((finding) => finding.level === "error").length;
  return NextResponse.json({ findings, errors, ok: errors === 0, lines: text.split("\n").length });
}
