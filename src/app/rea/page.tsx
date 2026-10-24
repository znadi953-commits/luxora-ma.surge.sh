import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ReaClient } from "@/rea-ui/rea-client";

import "@/app-shell/shell.css";
import "@/rea-ui/rea.css";

export const metadata: Metadata = {
  title: "RE lab",
  description: "Reverse engineering in the browser: ELF, PE, Mach-O, WASM, APK/DEX, ZIP, PCAP, JavaScript, strings, entropy, hashes and IOCs — free, static, nothing executed.",
  robots: { index: false, follow: false },
};

export default function ReaPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="rea" />
      <ReaClient />
    </div>
  );
}
