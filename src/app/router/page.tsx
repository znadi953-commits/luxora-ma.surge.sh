import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { RouterNav } from "@/router-ui/nav";
import { RouterClient } from "@/router-ui/router-client";

import "@/router-ui/router-ui.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "AI Router",
  robots: { index: false, follow: false },
};

export default function RouterPage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="router" />
      <RouterClient />
    </div>
  );
}
