import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { DroneClient } from "@/drone/drone-client";

/* /drone-insight — DroneInsight : le pilote agréé vole, l'IA analyse et rapporte.
   Une image, un secteur, un rapport structuré par le modèle de vision —
   pré-analyse seulement, confirmation humaine au sol. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "DroneInsight — analyse IA d'images de drone",
  description:
    "Photos de drone analysées par IA : défauts classés par gravité, éléments comptés, recommandations et rapport — panneaux solaires, agriculture, BTP, toits, lignes.",
  robots: { index: false, follow: false },
};

export default function DroneInsightPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <DroneClient />
    </div>
  );
}
