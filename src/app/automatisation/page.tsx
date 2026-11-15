import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { AutomationClient } from "@/automation-ui/automation-client";
import { AUTOMATION_COPY } from "@/automation/copy";
import { LAYERS } from "@/automation/automation";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/automation-ui/automation.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].automation;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/automatisation" },
  };
}

export const dynamic = "force-dynamic";

export default async function AutomationPage() {
  const lang = await getLang();
  const copy = AUTOMATION_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The seven layers, the three cases and the six questions are in the markup — the page has to be
   * readable with JavaScript off, because the difference between a demo and a system is exactly the
   * argument a client wants to read before signing anything. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.title,
    numberOfItems: LAYERS.length,
    itemListElement: LAYERS.map((layer, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: copy.layers[layer.id].name,
      description: copy.layers[layer.id].line,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="automatisation" lang={lang} />
      <AutomationClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
