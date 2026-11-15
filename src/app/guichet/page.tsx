import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { GuichetClient } from "@/guichet-ui/guichet-client";
import { CATALOG_COPY } from "@/services/catalog-copy";
import { SERVICES } from "@/services/catalog";

import "@/app-shell/shell.css";
import "@/visual/visual.css";

/* /guichet — the desk that answers from the price list.
 *
 * The page is server-rendered in the reader's language (the same cookie the bar reads), and the
 * conversation happens in the client component. What is deliberately NOT here: a model, an API key,
 * a fetch. The answers are the studio's own sentences over its own figures, so the page cannot
 * promise a price the studio does not charge.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].guichet;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/guichet" },
  };
}

export const dynamic = "force-dynamic";

export default async function GuichetPage() {
  const lang = await getLang();
  const copy = CATALOG_COPY[lang];

  /* The same catalogue /services emits, because the desk reads it: a crawler that finds this page
   * gets the nine offers with their starting prices, in the language of the page. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: "Zin — le guichet",
    url: "/guichet",
    itemListElement: SERVICES.map((service) => ({
      "@type": "Offer",
      name: copy.offers[service.id].name,
      description: copy.offers[service.id].line,
      ...(service.price ? { price: service.price, priceCurrency: "MAD" } : {}),
      url: `/services#${service.id}`,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={dirOf(lang)} data-lang={lang}>
      <AppNav current="guichet" lang={lang} />
      <GuichetClient lang={lang} />
      <SiteFooter lang={lang} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
    </div>
  );
}
