import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { InstaClient } from "@/insta-ui/insta-client";
import { RouterNav } from "@/router-ui/nav";

import "@/router-ui/router-ui.css";
import "@/insta-ui/insta.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Insta Studio",
  robots: { index: false, follow: false },
};

export default function InstaPage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="insta" />
      <InstaClient />
    </div>
  );
}
