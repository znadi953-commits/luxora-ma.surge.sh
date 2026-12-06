import { appNameFromHtml, iconPng, manifestFor } from "@/router/pwa";
import { isSiteId, readSite, siteDisabled } from "@/router/sites";

/* Les pièces de l'app installable d'une page publiée : manifest et icônes.
   Public, comme la page elle-même. */

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  if (!isSiteId(id)) return new Response("Not found", { status: 404 });

  const stopped = await siteDisabled(id).catch(() => false);
  if (stopped) return new Response("Not found", { status: 404 });

  if (file === "manifest.webmanifest") {
    const html = (await readSite(id)) ?? "";
    return new Response(manifestFor(appNameFromHtml(html, id), id), {
      headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "private, max-age=300" },
    });
  }

  const icon = /^icon-(192|512)\.png$/.exec(file);
  if (icon) {
    return new Response(new Uint8Array(iconPng(Number(icon[1]))), {
      headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" },
    });
  }

  return new Response("Not found", { status: 404 });
}
