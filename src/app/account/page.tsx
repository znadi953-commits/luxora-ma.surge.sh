import type { Metadata } from "next";

import { AccountClient } from "@/app-shell/account-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";

export const metadata: Metadata = { title: "Account", robots: { index: false, follow: false } };

export default function AccountPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="account" />
      <AccountClient />
    </div>
  );
}
