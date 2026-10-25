import type { Metadata } from "next";

import { currentUser } from "@/auth/current";
import { CrashGuard } from "@/app-shell/crash-guard";
import { shellFont } from "@/app-shell/font";
import { CodeClient } from "@/code-ui/code-client";

import "@/app-shell/shell.css";
import "@/code-ui/code.css";

export const metadata: Metadata = {
  title: "Zin Code · the console",
  description: "One box, a session that survives the tab, and every agent step written out as it happens.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CodePage() {
  /* the greeting uses the signed-in name; the page works signed out too (the API says no) */
  const user = await currentUser().catch(() => null);
  const name = (user?.name ?? user?.email?.split("@")[0] ?? "").split(/[\s.@]/)[0];
  return (
    <div className={`zn ${shellFont.variable}`}>
      <CrashGuard />
      <CodeClient name={name} />
    </div>
  );
}
