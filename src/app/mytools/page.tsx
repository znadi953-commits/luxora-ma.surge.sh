import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { OwnToolsClient } from "@/tools-ui/own-tools-client";

import "@/app-shell/shell.css";
import "@/tools-ui/own-tools.css";

export const metadata: Metadata = {
  title: "My tools",
  description:
    "The tools the agent wrote for this account: each one was run with a real sample before it was kept, each one can be run again here, and each one can be deleted.",
  robots: { index: false, follow: false },
};

export default function MyToolsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="mytools" />
      <OwnToolsClient />
    </div>
  );
}
