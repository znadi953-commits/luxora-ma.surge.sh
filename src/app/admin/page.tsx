import type { Metadata } from "next";

import { AdminClient } from "@/app-shell/admin-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="admin" />
      <AdminClient />
    </div>
  );
}
