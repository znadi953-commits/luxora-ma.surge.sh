import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { FileAgentClient } from "@/file-agent-ui/file-agent-client";
import { PAGE_META } from "@/i18n/meta";
import { dirOf, getLang } from "@/i18n/server";

import "@/app-shell/shell.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const meta = PAGE_META[lang].convert;
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: "/convert" },
  };
}

export default async function ConvertPage() {
  const lang = await getLang();
  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="convert" lang={lang} />
      <FileAgentClient initialLang={lang} />
      <SiteFooter lang={lang} />
    </div>
  );
}
