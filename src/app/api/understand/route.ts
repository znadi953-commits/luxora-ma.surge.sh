import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { buildGraph, graphText } from "@/understand/graph";
import { crawlSite, siteText } from "@/understand/site";

/* POST /api/understand { repo: "owner/repo" }  or  { site: "example.com" }

   Reads a public repository — files, symbols, imports, packages, hotspots, orphans, cycles, reading
   order — or a whole website: its pages, the links between them, what it is built with, the pages
   nothing links to and the basics it is missing. Keyless, and nothing is stored.

   The site half refuses to fetch anything inside the network this server runs on (see
   src/understand/site.ts), because "give me any URL" is exactly how a proxy gets abused. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { repo?: string; site?: string } = {};
  try {
    body = (await request.json()) as { repo?: string; site?: string };
  } catch {
    return NextResponse.json({ error: "Send JSON: {\"repo\": \"owner/repo\"} or {\"site\": \"example.com\"}." }, { status: 400 });
  }

  const site = (body.site ?? "").trim();
  if (site) {
    try {
      const graph = await crawlSite(site);
      return NextResponse.json({ graph, text: siteText(graph) });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "That site could not be read." }, { status: 422 });
    }
  }

  const repo = (body.repo ?? "").trim();
  if (!repo) return NextResponse.json({ error: "Give a repository (owner/repo) or a website address." }, { status: 400 });

  try {
    const graph = await buildGraph(repo);
    return NextResponse.json({ graph, text: graphText(graph) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That repository could not be read." }, { status: 422 });
  }
}
