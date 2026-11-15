import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { WatchClient } from "@/watch-ui/watch-client";

import "@/app-shell/shell.css";
import "@/watch-ui/watch.css";
import "@/watch-ui/watch-skin.css";
import "@/visual/visual.css";

export const metadata: Metadata = {
  title: "Live watch",
  description:
    "The live picture of any place on Earth from public keyless feeds: aircraft overhead, satellites and the next ISS pass, earthquakes, tropical systems and the weather.",
  robots: { index: false, follow: false },
};

export default function WatchPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="watch" />
      <WatchClient />
    </div>
  );
}
