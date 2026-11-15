import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ATLAS_COPY } from "@/atlas/copy";
import { NODES, STEPS, TABLE_ROWS } from "@/atlas/atlas";
import { AtlasClient } from "@/atlas-ui/atlas-client";

import "@/app-shell/shell.css";
import "@/app-shell/../visual/visual.css";
import "@/atlas-ui/atlas.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].atlas;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/atlas" },
  };
}

export const dynamic = "force-dynamic";

export default async function AtlasPage() {
  const lang = await getLang();
  const copy = ATLAS_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The sheet's own structure, in the markup: the map's nodes, the seven layers and the five steps.
   * A reader with JavaScript off gets the whole plan — the drawing is an aid, not the content. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.title,
    numberOfItems: NODES.length + TABLE_ROWS.length + STEPS.length,
    itemListElement: [
      ...NODES.map((node, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: copy.nodes[node.id].name,
        description: copy.nodes[node.id].note,
      })),
      ...TABLE_ROWS.map((row, index) => ({
        "@type": "ListItem",
        position: NODES.length + index + 1,
        name: copy.rows[row.id].what,
        description: copy.rows[row.id].where,
      })),
      ...STEPS.map((step, index) => ({
        "@type": "ListItem",
        position: NODES.length + TABLE_ROWS.length + index + 1,
        name: copy.steps[step.id].name,
        description: copy.steps[step.id].line,
      })),
    ],
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="atlas" lang={lang} />
      <AtlasClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
