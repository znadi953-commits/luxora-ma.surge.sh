import type { Metadata } from "next";

import { ApisClient } from "@/apis-ui/apis-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";

import "@/app-shell/shell.css";

/* /apis — free APIs, measured rather than promised.
 *
 * The catalogue is a typed list (src/apis/catalog.ts); the browser calls /api/free, which calls the
 * services for real and answers with status, milliseconds and a preview. Started from the Hacker
 * News API (github.com/HackerNews/API) and the free-API lists that circulate each year — with the
 * entries that no longer work kept on the page, because a list that hides its dead is a brochure.
 */

export const metadata: Metadata = {
  title: "Free APIs, measured — Zin",
  description: "Twenty-five keyless APIs called live, with status, latency and a preview of the answer — plus the ones that no longer work.",
  robots: { index: true, follow: true },
};

export default function ApisPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="apis" />
      <ApisClient />
      <SiteFooter />
    </div>
  );
}
