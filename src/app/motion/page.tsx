import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { MotionClient } from "@/motion-ui/motion-client";
import { RouterNav } from "@/router-ui/nav";

import "@/router-ui/router-ui.css";
import "@/insta-ui/insta.css";
import "@/motion-ui/motion.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Motion",
  robots: { index: false, follow: false },
};

export default function MotionPage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="motion" />
      <MotionClient />
    </div>
  );
}
