import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { FlowClient } from "@/flow-ui/flow-client";
import { RouterNav } from "@/router-ui/nav";

import "@/router-ui/router-ui.css";
import "@/flow-ui/flow.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Workflows",
  robots: { index: false, follow: false },
};

export default function FlowPage() {
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="flow" />
      <FlowClient />
    </div>
  );
}
