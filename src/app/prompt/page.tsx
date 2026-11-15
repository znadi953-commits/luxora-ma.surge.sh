import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { PromptClient } from "@/prompt-ui/prompt-client";

import "@/app-shell/shell.css";
import "@/prompt-ui/prompt.css";
import "@/visual/visual.css";

export const metadata: Metadata = {
  title: "Prompt composer · act as, create a, show as",
  description:
    "Build a prompt the way the sheet says: pick a role, a task and a format, add your subject, and copy it — or send it straight into the chat.",
  robots: { index: false, follow: false },
};

export default function PromptPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="prompt" />
      <PromptClient />
    </div>
  );
}
