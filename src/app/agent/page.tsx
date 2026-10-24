import type { Metadata } from "next";

import { AgentClient } from "@/app-shell/agent-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";

import "@/router-ui/router-ui.css";
import "@/app-shell/shell.css";

export const metadata: Metadata = { title: "Agent", robots: { index: false, follow: false } };

export default function AgentPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="agent" />
      <AgentClient />
    </div>
  );
}
