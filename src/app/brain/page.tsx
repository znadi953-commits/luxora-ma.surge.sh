import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { BrainClient } from "@/brain-ui/brain-client";
import { libraryStats } from "@/mind/library";

import "@/app-shell/shell.css";
import "@/brain-ui/brain.css";

/* the counts in the description are read from the corpus, because a metadata line that says "45
   methods" is wrong the first time anyone adds a brief */
const STATS = libraryStats();

export const metadata: Metadata = {
  title: "Bibliothèque — what the studio knows",
  description: `The studio's own knowledge, searchable: ${STATS.methods} method briefs, ${STATS.tools} tools with their real signatures, and ${STATS.pages} pages — ${STATS.words.toLocaleString("en-US")} indexed words, in Arabic, Darija, French and English.`,
  robots: { index: false, follow: false },
};

export default function BrainPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="brain" />
      <BrainClient stats={{ ...STATS }} />
    </div>
  );
}
