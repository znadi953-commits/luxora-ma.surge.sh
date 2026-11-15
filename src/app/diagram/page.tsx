import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { DiagramClient } from "@/diagram-ui/diagram-client";
import { SiteFooter } from "@/app-shell/site-footer";
import { LAYERS, TONES } from "@/diagram/model";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/diagram-ui/diagram.css";

/* /diagram — a repository or any website, drawn properly.
 *
 * The three projects this answers to ask for the same thing in different words: a diagram is a
 * plan before it is markup (drawio-skill), it obeys design rules or it is decoration
 * (diagram-design), and it is for a reader with a job (awesome-ux-skills). The samples that were
 * pasted show the target: layers as subgraphs, a role under every name, a verb on every arrow, one
 * closed tone set, and every box clickable through to its source.
 *
 * A repository is read from its own imports (src/diagram/model.ts); a website is walked page by page
 * (src/diagram/site.ts) — what it links to, what its forms post to, what it serves itself and which
 * third parties it loads. Both become the same model, validated by the same linter, rendered here.
 * No model call, no key: the same address always gives the same picture. */

export const metadata: Metadata = {
  title: "Diagram",
  description:
    "A GitHub repository or any public website drawn the way a diagram should be: layers as subgraphs, a role on every box, a verb on every edge, one tone set, a click to the source — as Mermaid and as a .drawio file, linted.",
  robots: { index: true, follow: true },
};

export default function DiagramPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="diagram" />
      <DiagramClient layers={LAYERS} tones={Object.keys(TONES)} />
      <SiteFooter />
    </div>
  );
}
