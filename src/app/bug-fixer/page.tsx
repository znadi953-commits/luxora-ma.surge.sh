import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { BugFixerClient } from "@/bugfixer/bugfixer-client";

/* /bug-fixer — le Bug Fixer Agent du pack, utilisable sur le web : analyse
   d'erreur structurée (cause, fix minimal, commandes de preuve) et relecture
   indépendante d'un fix. L'agent autonome avec terminal vit dans Claude
   Code / Cursor via les fichiers .claude/agents/ téléchargeables. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Bug Fixer Agent — de l'erreur au fix prouvé",
  description:
    "Collez une erreur et le code concerné : root cause, fix minimal, commandes de vérification, puis relecture indépendante du fix. Fichiers Claude Code / Cursor téléchargeables.",
  robots: { index: false, follow: false },
};

export default function BugFixerPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <BugFixerClient />
    </div>
  );
}
