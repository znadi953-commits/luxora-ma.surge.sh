import { headers } from "next/headers";

import { SITE_URL } from "@/site";

/** The canonical origin of *this* request.
 *
 *  The build-time value is the deployment's production URL, which is not always the domain a
 *  visitor arrived on (an alias, a preview, a custom domain). A sitemap that lists a host which
 *  answers 404 is worse than no sitemap, and a robots.txt pointing at it is worse still — so the
 *  request's own host wins when there is one, and the configured origin is the fallback. */
export async function canonicalOrigin(): Promise<string> {
  const list = await headers();
  const host = (list.get("x-forwarded-host") ?? list.get("host") ?? "").split(",")[0].trim();
  const proto = (list.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host) || host.startsWith("localhost") || host.startsWith("127.")) return SITE_URL;
  return `${proto}://${host}`;
}
