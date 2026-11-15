import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { CharactersClient } from "@/tools-ui/characters-client";
import { CHARACTERS_COPY } from "@/tools/characters-copy";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/tools-ui/tools.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].characters;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/caracteres" },
  };
}

export const dynamic = "force-dynamic";

export default async function CharactersPage() {
  const lang = await getLang();
  const copy = CHARACTERS_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The eight kinds are served as text: the page names every character it knows about even before a
   * visitor pastes anything, which is what makes it a reference and not only a button. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: copy.ui.title,
    description: copy.ui.lead,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "MAD" },
    featureList: Object.values(copy.kinds).map((kind) => kind.name),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="caracteres" lang={lang} />
      <CharactersClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
