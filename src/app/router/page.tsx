import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { redirect } from "next/navigation";

import { currentUser, isAdmin } from "@/auth/current";

import { RouterNav } from "@/router-ui/nav";
import { RouterClient } from "@/router-ui/router-client";

import "@/router-ui/router-ui.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "AI providers",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/* Provider keys, models and the router's API keys: the site admin only. */
export default async function RouterPage() {
  if (!isAdmin(await currentUser())) redirect("/admin");
  return (
    <div className={`rt ${inter.variable}`}>
      <RouterNav current="router" />
      <RouterClient />
    </div>
  );
}
