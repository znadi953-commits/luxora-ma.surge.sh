import { userFromRequest } from "@/auth/current";
import { publishSite, sitesOrigin } from "@/router/sites";

/* Publishes a page built in the chat and answers with its public link.
   The publish is recorded against the signed-in user (sites tracker) so the
   owner can stop a client's site from the admin panel. */

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { html?: unknown };
  const html = typeof body.html === "string" ? body.html : "";
  if (!/<html|<body|<!doctype/i.test(html)) return Response.json({ error: "Send a complete HTML page" }, { status: 400 });
  const user = await userFromRequest(request);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    const id = await publishSite(html, { userId: user.id });
    // relative when no sites domain is set: the page resolves it against its own address
    return Response.json({ id, url: `${sitesOrigin() ?? ""}/p/${id}` });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
