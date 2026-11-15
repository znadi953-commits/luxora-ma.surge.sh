import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ARCH_COPY } from "@/architecture/copy";
import { CORE, LAYERS, RAILS, ROADMAP } from "@/architecture/arch";
import { ArchClient } from "@/architecture-ui/arch-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/architecture-ui/arch.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].architecture;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/architecture" },
  };
}

export const dynamic = "force-dynamic";

export default async function ArchitecturePage() {
  const lang = await getLang();
  const copy = ARCH_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The stack is in the markup, layer by layer, with its two rails and the agent loop: the page has
   * to be readable with JavaScript off, because it is the page a client keeps when he wants to know
   * what he bought. The one control only opens a layer's detail. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.title,
    numberOfItems: LAYERS.length + CORE.length + ROADMAP.length,
    itemListElement: [
      ...LAYERS.map((layer) => ({
        "@type": "ListItem",
        position: layer.index,
        name: copy.layers[layer.id].name,
        description: copy.layers[layer.id].what,
      })),
      ...CORE.map((step, index) => ({
        "@type": "ListItem",
        position: LAYERS.length + index + 1,
        name: copy.core[step.id].name,
        description: copy.core[step.id].line,
      })),
      ...ROADMAP.map((stage, index) => ({
        "@type": "ListItem",
        position: LAYERS.length + CORE.length + index + 1,
        name: copy.stages[stage.id],
        description: stage.chips.map((chip) => `${chip.label} (${copy.tones[chip.tone]})`).join(" · "),
      })),
    ],
    about: RAILS.map((rail) => copy.rails[rail.id].name),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="architecture" lang={lang} />
      <ArchClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
