import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SecurityClient } from "@/security-ui/security-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/visual/audit-skin.css";
import "@/security-ui/security.css";

export const metadata: Metadata = {
  title: "Security audit",
  description:
    "Open a site and read what it actually answers: TLS, headers, cookies, CORS, the files that should never be public, and the third-party code on the page — every finding printed with the evidence that produced it.",
  robots: { index: false, follow: false },
};

export default function SecurityPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="security" />
      <SecurityClient />
    </div>
  );
}
