import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ContextClient } from "@/context-ui/context-client";

import "@/app-shell/shell.css";
import "@/context-ui/context.css";

export const metadata: Metadata = {
  title: "Long context",
  description:
    "Give the agent a whole book, report or repository: it is stored whole, cut on its own headings, and every question opens only the sections that answer it — with the coverage and the citations shown.",
  robots: { index: false, follow: false },
};

export default function ContextPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="context" />
      <ContextClient />
    </div>
  );
}
