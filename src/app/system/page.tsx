import type { Metadata } from "next";

import { SystemClient } from "@/agentic-system-ui/system-client";
import { systemInventory } from "@/agentic-system/checks";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { PAGE_META } from "@/i18n/meta";
import { dirOf, getLang } from "@/i18n/server";

import "@/app-shell/shell.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const meta = PAGE_META[lang].system;
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: "/system" },
  };
}

export default async function SystemPage() {
  const lang = await getLang();
  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="system" lang={lang} />
      <SystemClient initialLang={lang} inventory={systemInventory()} />
      <SiteFooter lang={lang} />
    </div>
  );
}
