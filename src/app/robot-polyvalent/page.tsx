import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { RobotClient } from "@/robot/robot-client";

/* /robot-polyvalent — OmniBrain : le cerveau robot universel, en Phase 1 (simulation).
   LLM pour comprendre, validateur déterministe pour autoriser, simulateur pour exécuter.
   Le physique (ROS 2 + HAL) se branche chez le client, derrière le même validateur. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Robot Polyvalent — OmniBrain",
  description:
    "Un cerveau robot hardware-agnostic : ordres en darija, français, anglais ou arabe, plan validé par des règles de sécurité, exécution simulée puis réelle via HAL/ROS 2.",
  robots: { index: false, follow: false },
};

export default function RobotPolyvalentPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <RobotClient />
    </div>
  );
}
