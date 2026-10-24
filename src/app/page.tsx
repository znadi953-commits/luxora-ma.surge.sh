import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { shellFont } from "@/app-shell/font";
import { Landing } from "@/app-shell/landing";
import { readSession, SESSION_COOKIE } from "@/auth/session";
import { getPricing } from "@/db/settings";
import { SITE_TITLE } from "@/site";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  alternates: { canonical: "/" },
};

export const dynamic = "force-dynamic";

/* Public home page; signed-in visitors go straight to their dashboard. */
export default async function HomePage() {
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value).catch(() => null);
  if (session) redirect("/home");
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <Landing pricing={pricing} />
    </div>
  );
}
