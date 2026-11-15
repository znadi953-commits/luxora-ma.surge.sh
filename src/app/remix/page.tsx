import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { RemixClient } from "@/remix-ui/remix-client";

import "@/app-shell/shell.css";
import "@/remix-ui/remix.css";

export const metadata: Metadata = {
  title: "Remix a video",
  description:
    "Take a video that worked apart: its beats with real timings, ten hooks, titles and a shot list that opens in free footage.",
  robots: { index: false, follow: false },
};

export default function RemixPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="remix" />
      <RemixClient />
    </div>
  );
}
