import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { drawioLink, fileName, mapToMermaid } from "@/learn/drawio";
import { mapSvg } from "@/learn/map";
import { getMap } from "@/learn/store";

/* GET /api/learn/map/<id>            the map as JSON, plus the editable draw.io link
   GET /api/learn/map/<id>?svg=1      the drawing as a file, to keep or drop in a slide
   GET /api/learn/map/<id>?drawio=1   the same drawing as a draw.io document you can edit
   GET /api/learn/map/<id>?mermaid=1  the same shape as text, for a README or a Notion page */

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id } = await context.params;
  const found = await getMap(user.id, id);
  if (!found) return NextResponse.json({ error: "That map is not here — draw it again." }, { status: 404 });

  const wanted = new URL(request.url).searchParams;

  if (wanted.get("drawio")) {
    const doc = drawioLink(found.map);
    return new Response(doc.xml, {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "content-disposition": `attachment; filename="${fileName(found.map)}"`,
        "cache-control": "private, no-store",
      },
    });
  }

  if (wanted.get("mermaid")) {
    return new Response(mapToMermaid(found.map), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "private, no-store",
      },
    });
  }

  if (wanted.get("svg")) {
    const slug = found.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "map";
    return new Response(mapSvg(found.map, { width: 960 }), {
      headers: {
        "content-type": "image/svg+xml; charset=utf-8",
        "content-disposition": `attachment; filename="zin-map-${slug}.svg"`,
        "cache-control": "private, no-store",
      },
    });
  }
  /* A map drawn before this existed still gets a link: the document is built from what was stored. */
  return NextResponse.json({ ...found, drawio: drawioLink(found.map), mermaid: mapToMermaid(found.map) });
}
