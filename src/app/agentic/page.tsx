import type { Metadata } from "next";

import { AgenticClient } from "@/agentic-ui/agentic-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { ENGINES, RECIPES, SAFE_OUTPUTS, TOOLSETS, TRIGGERS } from "@/export/agentic";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/agentic-ui/agentic.css";

/* /agentic — a GitHub Agentic Workflow, built correctly.
 *
 * The file format is GitHub's (gh-aw): Markdown in .github/workflows/ whose front matter declares
 * triggers, read-only permissions, the AI engine and the "safe outputs" it may conclude with. The
 * traps are real (permissions that look generous but are not, an engine that needs one specific
 * write permission, a schedule that is a word rather than a cron, a compiler that injects
 * create-issue when you declare nothing), so the file is generated from a checked spec instead of
 * being written out by hand from memory.
 *
 * Everything happens in the browser: no request, no key, no account, no model. What it needs from
 * you is a repository and an engine credential on GitHub's side — never this site's. */

export const metadata: Metadata = {
  title: "Agentic workflows",
  description:
    "Build a GitHub Agentic Workflow file: trigger, read-only permissions, engine, toolsets and safe outputs — validated, previewed, and ready for gh aw compile.",
  robots: { index: true, follow: true },
};

export default function AgenticPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="agentic" />
      <AgenticClient recipes={RECIPES} engines={ENGINES} triggers={TRIGGERS} toolsets={TOOLSETS} safeOutputs={SAFE_OUTPUTS} />
      <SiteFooter />
    </div>
  );
}
