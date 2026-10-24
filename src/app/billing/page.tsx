import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { BillingClient } from "@/app-shell/billing-client";
import { shellFont } from "@/app-shell/font";

export const metadata: Metadata = { title: "Tokens & plans", robots: { index: false, follow: false } };

export default function BillingPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="billing" />
      <BillingClient />
    </div>
  );
}
