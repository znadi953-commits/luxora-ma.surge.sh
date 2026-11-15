import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { SimpleChat } from "@/app/chat/simple-page";

/* /chat — ghir chat, safi : titre, barre, conversation. Rien d'autre sur la page.
   L'agent vit sur /agent, l'équipe sur /agents. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Chat — Zin",
  description: "Une conversation avec Zin : écrivez, il répond. Trois questions gratuites sans compte.",
  robots: { index: false, follow: false },
};

export default function ChatPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <SimpleChat />
    </div>
  );
}
