import { existsSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { StackClient } from "@/stack-ui/stack-client";
import { LAYERS } from "@/stack/architecture";

import "@/app-shell/shell.css";
import "@/stack-ui/stack.css";
import "@/visual/visual.css";

export const metadata: Metadata = {
  title: "Architecture · Zin measured against the eight layers",
  description:
    "The eight kinds of model and the eight layers of an agent, audited against this repository: what Zin has, which file does it, and what is honestly missing.",
  robots: { index: false, follow: false },
};

/* The audit is done on the server, against the files themselves: a row may only say "present" when
   the file it names is really in the repository. That is the whole point of the page — a self-audit
   that cannot lie about itself. */
export default function StackPage() {
  const root = process.cwd();
  const files: Record<string, boolean> = {};
  const collect = (list: { path: string }[]) => {
    for (const item of list) files[item.path] = existsSync(path.join(root, item.path));
  };
  for (const layer of LAYERS) collect(layer.evidence);
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="stack" />
      <StackClient files={files} />
    </div>
  );
}
