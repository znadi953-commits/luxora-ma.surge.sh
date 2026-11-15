import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ReadClient } from "@/read-ui/read-client";

import "@/app-shell/shell.css";
import "@/read-ui/read.css";

export const metadata: Metadata = {
  title: "Read a document",
  description:
    "Word, Excel, PowerPoint, PDF, CSV, HTML, JSON or text becomes Markdown on this server — no key, no cloud — ready to copy, download, or hand to the agent.",
  robots: { index: false, follow: false },
};

export default function ReadPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="read" />
      <ReadClient />
    </div>
  );
}
