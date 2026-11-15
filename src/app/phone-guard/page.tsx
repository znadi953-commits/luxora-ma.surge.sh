import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { PhoneGuardClient } from "@/phone-guard/phone-guard-client";

/* /phone-guard — Phone Guard tout seul : l'agent de support sécurité téléphone.
   Un appel modèle par message via /api/phone-guard ; le bloc JSON d'escalade
   devient un ticket copiable sur la page (le workflow n8n le prend en charge dehors). */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Phone Guard — support sécurité téléphone",
  description:
    "Téléphone piraté, compte WhatsApp volé, téléphone perdu, SMS d'arnaque : Phone Guard vous guide pas à pas, en darija, français ou anglais. Jamais de mot de passe demandé.",
  robots: { index: false, follow: false },
};

export default function PhoneGuardPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <PhoneGuardClient />
    </div>
  );
}
