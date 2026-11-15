import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { LeadsClient } from "@/leads-ui/leads-client";
import { RouterNav } from "@/router-ui/nav";

import "@/router-ui/router-ui.css";
import "@/leads-ui/leads.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Leads",
  robots: { index: false, follow: false },
};

export default function LeadsPage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="leads" />
      <LeadsClient />
    </div>
  );
}
