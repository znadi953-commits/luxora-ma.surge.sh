import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SandboxClient } from "@/sandbox-ui/sandbox-client";

import "@/app-shell/shell.css";
import "@/sandbox-ui/sandbox.css";

export const metadata: Metadata = {
  title: "Sandbox",
  description:
    "Run JavaScript on the server in a locked context, Python in your browser through WebAssembly, or an HTML page live — and read the real output, not a description of it.",
  robots: { index: false, follow: false },
};

export default function SandboxPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="sandbox" />
      <SandboxClient />
    </div>
  );
}
