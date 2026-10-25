import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { buildGraph, graphText } from "@/understand/graph";

/* POST /api/understand { repo: "owner/repo" | "https://github.com/owner/repo" }

   Reads a public repository and answers with its map: files, symbols, imports,
   the packages it leans on, the hotspots, the orphans and the cycles, plus a
   reading order. Keyless — the archive comes from GitHub, the fallback listing
   from jsDelivr — and nothing is stored. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { repo?: string } = {};
  try {
    body = (await request.json()) as { repo?: string };
  } catch {
    return NextResponse.json({ error: "Send JSON: {\"repo\": \"owner/repo\"}." }, { status: 400 });
  }
  const repo = (body.repo ?? "").trim();
  if (!repo) return NextResponse.json({ error: "Give a repository: owner/repo or a GitHub link." }, { status: 400 });

  try {
    const graph = await buildGraph(repo);
    return NextResponse.json({ graph, text: graphText(graph) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That repository could not be read." }, { status: 422 });
  }
}
