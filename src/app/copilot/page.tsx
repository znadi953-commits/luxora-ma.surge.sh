import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import { CopilotApp } from "@/copilot-ui/copilot-app";

/* /copilot — Zin Copilot, la surface installable (PWA) façon Copilot :
 * écran d'accueil noir, gros micro, « Des idées pour commencer », ton
 * (Créatif/Équilibré/Précis), composer « Demande-moi n'importe quoi… »,
 * voix (ChatMic), images (vision) et recherche web.
 * Le manifest dédié (/copilot.webmanifest) pointe start_url ici — l'app
 * s'installe sur le téléphone avec son nom et ses icônes Zin. */

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Zin Copilot — ton copilote IA",
  description:
    "Pose ta question à voix haute ou par écrit — Zin comprend الدارجة، français et English, cherche sur le web et répond. Installable sur ton téléphone comme une app.",
  robots: { index: false, follow: false },
  manifest: "/copilot.webmanifest",
  appleWebApp: { capable: true, title: "Zin Copilot", statusBarStyle: "black-translucent" },
  icons: { icon: "/copilot/zin-192.png", apple: "/copilot/zin-192.png" },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function CopilotPage() {
  return (
    <div className={inter.variable} style={{ background: "#000", height: "100dvh", overflow: "hidden" }}>
      <CopilotApp />
    </div>
  );
}
