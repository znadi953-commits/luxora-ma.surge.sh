import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { HyperStackClient } from "@/hyperstack-ui/hyperstack-client";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "HyperStack — Python vLLM · LangGraph Self-Healing · Rust Router · Vision-to-Action",
  description:
    "Architecture temps réel : Next.js UI → Rust/WASM Router (<1ms) → Python vLLM → LangGraph Self-Correction → Vision-to-Action Playwright/PyAutoGUI → Tauri Desktop.",
};

export default function HyperStackPage() {
  return (
    <div className={`zn ${shellFont.variable}`} style={{ minHeight: "100dvh", background: "#060911" }}>
      <AppNav current="nexus" />
      <HyperStackClient />
    </div>
  );
}
