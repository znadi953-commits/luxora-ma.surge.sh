import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { SimpleChat } from "@/app/chat/simple-page";

/* /chat — ghir chat, safi : titre, barre, conversation. Rien d'autre sur la page.
   L'agent vit sur /agent, l'équipe sur /agents. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "ChatAgent",
  description:
    "ChatAgent — Construisez des agents IA, entraînez-les sur les données de chaque entreprise et connectez-les à vos plateformes et appareils (PC, Mac, Android, iOS, Watch, IoT).",
  robots: { index: false, follow: false },
};

export default function ChatPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#212121", minHeight: "100dvh" }}>
      <SimpleChat />
    </div>
  );
}
