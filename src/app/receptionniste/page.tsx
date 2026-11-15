import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { ReceptionnisteClient } from "@/receptionniste/receptionniste-client";

/* /receptionniste — la réceptionniste WhatsApp des cliniques, dentistes, salons
   et auto-écoles, en démo directe : elle parle darija, prend les rendez-vous
   un champ à la fois, ne connaît que ce que le commerce a rempli, et passe
   la main à un humain en urgence. Le vrai canal WhatsApp + Google Calendar
   vit dans le workflow n8n, avec le même prompt. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Réceptionniste WhatsApp — cliniques, dentistes, salons, auto-écoles",
  description:
    "Une réceptionniste qui répond sur WhatsApp 24/7 en darija, réserve, déplace et annule les rendez-vous, envoie les rappels 24h et 2h, et transfère les urgences à un humain.",
  robots: { index: false, follow: false },
};

export default function ReceptionnistePage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <ReceptionnisteClient />
    </div>
  );
}
