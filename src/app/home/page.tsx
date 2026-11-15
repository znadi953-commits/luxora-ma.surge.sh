import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { HomeDashboard } from "@/app-shell/home-dashboard";
import { currentUser } from "@/auth/current";

export const metadata: Metadata = { title: "Home", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="home" />
      <HomeDashboard name={user.name} />
    </div>
  );
}
