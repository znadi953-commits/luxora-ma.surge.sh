import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { CeoClient } from "@/ceo-ui/ceo-client";
import { assertCeoRegistry, ceoInventory } from "@/ceo/registry";
import { PAGE_META } from "@/i18n/meta";
import { dirOf, getLang } from "@/i18n/server";

import "@/app-shell/shell.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const meta = PAGE_META[lang].ceo;
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: "/ceo" },
  };
}

export default async function CeoPage() {
  const lang = await getLang();
  assertCeoRegistry();
  const departments = ceoInventory();
  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="ceo" lang={lang} />
      <CeoClient initialLang={lang} departments={departments} />
      <SiteFooter lang={lang} />
    </div>
  );
}
