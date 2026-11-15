import { apexBrief, buildMap } from "@/apex/map";

/* The face's own numbers, for the audit and for anyone who wants to know what this build can do
   without trusting a screenshot. Signed-in only: it lists the tool names. */

export const dynamic = "force-dynamic";

export async function GET() {
  const map = buildMap();
  return Response.json({
    counts: map.counts,
    summary: map.summary,
    nodes: map.nodes.map((node) => ({
      id: node.id,
      label: node.label,
      line: node.line,
      tools: node.tools,
      page: node.page ?? null,
    })),
    briefChars: apexBrief(map).length,
  });
}
