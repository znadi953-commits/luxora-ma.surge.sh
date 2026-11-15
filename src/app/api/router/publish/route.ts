import { publishSite, sitesOrigin } from "@/router/sites";

/* Publishes a page built in the chat and answers with its public link. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { html?: unknown };
  const html = typeof body.html === "string" ? body.html : "";
  if (!/<html|<body|<!doctype/i.test(html)) return Response.json({ error: "Send a complete HTML page" }, { status: 400 });
  try {
    const id = await publishSite(html);
    // relative when no sites domain is set: the page resolves it against its own address
    return Response.json({ id, url: `${sitesOrigin() ?? ""}/p/${id}` });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
