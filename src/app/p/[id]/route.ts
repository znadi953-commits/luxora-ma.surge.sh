import { injectReplayButton } from "@/replay/replay";
import { withNavScrollFix } from "@/router-ui/site-tools";
import { withInstallableApp } from "@/router/pwa";
import { isSiteId, readSite, siteDisabled, sitesOrigin, withStorageShim } from "@/router/sites";

/* A published page (see src/router/sites.ts). Public: the password gate lets
   /p/ through so the link can be shared. */

export const dynamic = "force-dynamic";

const notFound = () =>
  new Response("This page does not exist (or was removed).", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSiteId(id)) return notFound();

  /* Never run a published page on the studio's own origin. */
  const origin = sitesOrigin();
  const here = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? here.host;
  if (origin && new URL(origin).host !== forwardedHost) {
    return Response.redirect(`${origin}/p/${id}`, 308);
  }

  /* The owner can stop a client's site (unpaid). Unknown/untracked ids keep working; a database
     hiccup fails open so a paying client's page never dies because of infrastructure. */
  const stopped = await siteDisabled(id).catch((error) => {
    console.error(`[p/${id}] could not read the disable flag — serving anyway:`, error instanceof Error ? error.message : error);
    return false;
  });
  if (stopped) return notFound();

  const stored = await readSite(id);
  if (stored === null) return notFound();
  /* Toute page publiée est une app installable (Windows/Mac) : manifest,
     icônes, service worker et bouton d'installation injectés à la volée. */
  /* Visitors get the live page; one floating «replay» button mounts the deterministic rebuild on demand. */
  const html = injectReplayButton(withNavScrollFix(withInstallableApp(stored, id)));

  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    // browser cache only: the same path answers differently per domain
    "cache-control": "private, max-age=300",
    "x-robots-tag": "noindex",
    "referrer-policy": "no-referrer",
  };
  if (origin) return new Response(html, { headers });
  /* No separate origin configured: sandbox the page (opaque origin). */
  headers["content-security-policy"] =
    "sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock";
  return new Response(withStorageShim(html), { headers });
}
