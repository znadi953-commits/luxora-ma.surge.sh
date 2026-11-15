import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { ContractClient } from "@/contract/contract-client";

/* /contract-intelligence — Contract Intelligence pour grandes sociétés : on
   colle un contrat, l'IA extrait le schéma complet avec preuves, classe le
   risque (vert/orange/rouge) et propose les alertes d'échéance. Aide à la
   revue seulement — la validation finale appartient au juriste. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Contract Intelligence — analyse IA de contrats",
  description:
    "Extraction structurée de contrats (parties, dates, montants, renouvellement, pénalités), clauses à risque classées, alertes 90/60/30 jours — pour équipes juridiques, achats et finance.",
  robots: { index: false, follow: false },
};

export default function ContractIntelligencePage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <ContractClient />
    </div>
  );
}
