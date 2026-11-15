import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { RouterNav } from "@/router-ui/nav";
import { VoiceClient } from "@/voice-ui/voice-client";

import "@/router-ui/router-ui.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Voice",
  robots: { index: false, follow: false },
};

export default function VoicePage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="voice" />
      <VoiceClient />
    </div>
  );
}
