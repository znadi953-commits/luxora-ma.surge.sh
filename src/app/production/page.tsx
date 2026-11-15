import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { ProductionClient } from "@/production/production-client";

/* /production — l'agent WhatsApp de suivi de production et des pannes :
   un vocal d'ouvrier en darija devient un ticket structuré, une alerte au
   technicien, une ligne de production. Démo directe ici ; le vrai canal
   WhatsApp + Sheets + rapports vit dans le workflow n8n, même prompt. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Agent Production & Maintenance — usines et ateliers",
  description:
    "L'opérateur envoie une note vocale en darija sur WhatsApp : l'agent crée le ticket de panne, alerte le technicien, enregistre la production et prépare le rapport du manager.",
  robots: { index: false, follow: false },
};

export default function ProductionPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <ProductionClient />
    </div>
  );
}
