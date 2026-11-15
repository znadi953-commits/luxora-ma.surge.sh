import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ShellClient } from "@/shell-ui/shell-client";

import "@/app-shell/shell.css";
import "@/shell-ui/shell.css";

export const metadata: Metadata = {
  title: "Shell setup",
  description:
    "zsh + oh-my-zsh without the homework: pick the plugins you actually use, read the .zshrc it generates line by line, copy it. The plugin catalogue is read live from the project.",
  robots: { index: false, follow: false },
};

export default function ShellPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="shell" />
      <ShellClient />
    </div>
  );
}
