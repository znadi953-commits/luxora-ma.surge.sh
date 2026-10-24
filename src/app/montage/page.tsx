import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { MontageClient } from "@/montage-ui/montage-client";
import { RouterNav } from "@/router-ui/nav";

import "@/router-ui/router-ui.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Montage",
  robots: { index: false, follow: false },
};

export default function MontagePage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="montage" />
      <MontageClient />
    </div>
  );
}
