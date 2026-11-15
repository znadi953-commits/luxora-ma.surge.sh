import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { SiteAgentClient } from "@/site-agent/site-agent-client";

/* /site-agent — l'agent qui se branche sur le site d'un client : il lit la
   page publique, répond aux visiteurs depuis ce seul contenu, et s'installe
   chez le client par un code à coller ou un fichier téléchargeable.
   Idée reprise de siteagent.ai, sans la voix : du chat texte, honnête. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Site Agent — votre site répond à vos visiteurs",
  description:
    "Collez l'adresse de votre site : l'agent le lit et répond aux visiteurs à partir de votre contenu, dans leur langue. Widget installable par code à coller ou fichier téléchargeable.",
  robots: { index: false, follow: false },
};

export default function SiteAgentPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <SiteAgentClient />
    </div>
  );
}
