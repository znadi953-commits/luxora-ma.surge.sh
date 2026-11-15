import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ContentClient } from "@/content-ui/content-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/visual/audit-skin.css";
import "@/content-ui/content.css";

export const metadata: Metadata = {
  title: "Content engine — one idea, six agents, thirty pieces",
  description:
    "Write one idea and six rooms work on it: research, scripts, video sheets, covers, captions, metrics. Thirty pieces out, each one the text the room actually produced, with the checker's verdict beside it.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/content" },
};

export default function ContentPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="content" />
      <ContentClient />
    </div>
  );
}
