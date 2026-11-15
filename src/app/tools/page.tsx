import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ToolsClient } from "@/tools-ui/tools-client";

import "@/app-shell/shell.css";
import "@/tools-ui/tools.css";
/* `tools.css` est partagé avec /caracteres et /delivrabilite : il ne porte plus les classes `lx-*`
   dont cette page a besoin (57 classes, aucune définition — la page se rendait à nu). Ce fichier-ci
   ne contient que le terminal. */
import "@/tools-ui/tools-terminal.css";

export const metadata: Metadata = {
  title: "Linux Tools",
  description: "sherlock, spiderfoot, scrapy, yt-dlp, nmap, wireshark and open-interpreter as one free toolbox — plus the local kit.",
  robots: { index: false, follow: false },
};

export default function ToolsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="tools" />
      <ToolsClient />
    </div>
  );
}
