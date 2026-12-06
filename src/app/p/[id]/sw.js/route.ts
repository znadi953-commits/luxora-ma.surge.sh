import { serviceWorkerFor } from "@/router/pwa";
import { isSiteId, siteDisabled } from "@/router/sites";

/* Le service worker de l'app installable : son scope est /p/<id>/, il garde
   la page en cache pour qu'elle se lance comme un logiciel, même hors-ligne. */

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isSiteId(id)) return new Response("Not found", { status: 404 });

  const stopped = await siteDisabled(id).catch(() => false);
  if (stopped) return new Response("Not found", { status: 404 });
  return new Response(serviceWorkerFor(id), {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": `/p/${id}/` },
  });
}
