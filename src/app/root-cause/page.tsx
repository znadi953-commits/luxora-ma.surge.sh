import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { RootCauseClient } from "@/rootcause-ui/root-cause-client";

import "@/app-shell/shell.css";
import "@/rootcause-ui/root-cause.css";

export const metadata: Metadata = {
  title: "Root-Cause Fixer — diagnostic cause racine multi-domaines",
  description: "Un symptôme usine, code, structure ou modèle IA devient une analyse cause racine : causes classées, tests qui tranchent, chaîne des 5 Pourquoi et correctif proposé — jamais appliqué tout seul.",
  robots: { index: false, follow: false },
};

export default function RootCausePage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="root-cause" />
      <RootCauseClient />
    </div>
  );
}
