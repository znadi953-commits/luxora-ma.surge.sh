import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { LocativeClient } from "@/locative/locative-client";

/* /gestion-locative — l'agent WhatsApp des propriétaires, conciergeries Airbnb
   et syndics : pannes en tickets, loyers rappelés poliment, check-in, ménage,
   charges. Démo directe ; le vrai WhatsApp + Sheets vit dans n8n, même prompt. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Gestion Locative & Syndic — agent WhatsApp",
  description:
    "Un assistant WhatsApp en darija pour la gestion locative et le syndic : tickets de panne, rappels de loyer, check-in/check-out Airbnb, planning ménage, charges de résidence.",
  robots: { index: false, follow: false },
};

export default function GestionLocativePage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <LocativeClient />
    </div>
  );
}
