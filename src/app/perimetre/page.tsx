import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ScopeClient } from "@/scope-ui/scope-client";
import { BRANCHES } from "@/scope/scope";
import { SCOPE_COPY } from "@/scope/copy";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/scope-ui/scope.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].scope;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/perimetre" },
  };
}

export const dynamic = "force-dynamic";

export default async function ScopePage() {
  const lang = await getLang();
  const copy = SCOPE_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The scope is in the markup, not only in the bundle: a crawler — and a client who opens the page
   * with JavaScript off — must see the eight branches and the thirty lines, refusals included.
   * A scope that only renders in a browser is a scope nobody can quote back at us. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.title,
    numberOfItems: BRANCHES.length,
    itemListElement: BRANCHES.map((branch, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: copy.branches[branch.id].name,
      description: copy.branches[branch.id].line,
      item: {
        "@type": "ItemList",
        numberOfItems: branch.items.length,
        itemListElement: branch.items.map((item, order) => ({
          "@type": "ListItem",
          position: order + 1,
          name: copy.items[item.id]?.name ?? item.id,
          description: copy.statuses[item.status].label,
        })),
      },
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="perimetre" lang={lang} />
      <ScopeClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
