import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { SiteFooter } from "@/app-shell/site-footer";
import { shellFont } from "@/app-shell/font";
import { MediaClient } from "@/media-ui/media-client";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/media-ui/media.css";

/* /media — the free image and video pipeline, with the receipts.
 *
 * The complaint was exact: generated pictures come back with a logo, and clips do not always play.
 * Both are real, and both deserve evidence rather than a promise — so this page shows three real
 * files, reads them in front of the visitor, and states what the site does about each problem.
 * Public on purpose: the person deciding whether the free tools are worth anything has not signed
 * up yet. */

export const metadata: Metadata = {
  title: "Free media, measured",
  description:
    "Free image and video on Zin, with the receipts: every clip's index is moved to the front so phones play it instantly, every file is read for size, frames, codec and stamp before it is stored — and a broken file is refused with a reason.",
  robots: { index: true, follow: true },
};

export default function MediaPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="media" />
      <MediaClient />
      <SiteFooter />
    </div>
  );
}
