import { requireUser } from "@/auth/guard";
import { pagesBundle, slugOf, titleOf, zipStore } from "@/export/pages";

/* POST /api/sites/export { html, title?, description? } → a zip of a complete static site.
 *
 * The page exists in the chat already; this is the way out of the preview and onto free hosting.
 * Free, no key, nothing sent anywhere: the archive is built in the function and returned. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { html?: unknown; title?: unknown; description?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON: { \"html\": \"<!doctype html>…\" }." }, { status: 400 });
  }
  const html = typeof body.html === "string" ? body.html : "";
  if (html.length < 30 || !/<html|<body|<!doctype|<h1/i.test(html)) {
    return Response.json({ error: "Send a complete page — a <!doctype html> and something inside it." }, { status: 400 });
  }
  if (html.length > 2_000_000) return Response.json({ error: "That page is over 2 MB; trim the inline images first." }, { status: 413 });

  const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 90) : titleOf(html);
  const files = pagesBundle(html, {
    title,
    description: typeof body.description === "string" ? body.description : "",
    owner: user.name || user.email,
  });
  const zip = zipStore(files);
  const name = `${slugOf(title)}-github-pages.zip`;

  return new Response(zip as unknown as BodyInit, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${name}"`,
      "content-length": String(zip.length),
      "cache-control": "no-store",
    },
  });
}
