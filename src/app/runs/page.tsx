import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { RunsClient } from "@/runs-ui/runs-client";

import "@/app-shell/shell.css";
import "@/runs-ui/runs.css";

export const metadata: Metadata = {
  title: "Agent checkpoints",
  description: "Every agent run, kept: the prompt, the tools it used in order, and the answer it ended on.",
  robots: { index: false, follow: false },
};

export default function RunsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="runs" />
      <RunsClient />
    </div>
  );
}
