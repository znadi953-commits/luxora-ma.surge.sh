import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { ServicesClient } from "@/services-ui/services-client";
import { SERVICES } from "@/services/catalog";
import { CATALOG_COPY } from "@/services/catalog-copy";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/services-ui/services.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].services;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/services" },
  };
}

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const lang = await getLang();
  const c = CATALOG_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The price list is in the markup, not only in the client bundle: a page a client cannot read with
   * JavaScript off is a page that hid its prices from a crawler. The crawler gets the same language
   * as the visitor, because the names and the lines come from the same table the page renders. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: "Zin — services",
    itemListElement: SERVICES.map((service) => ({
      "@type": "Offer",
      name: c.offers[service.id].name,
      description: c.offers[service.id].line,
      ...(service.price ? { price: service.price, priceCurrency: "MAD" } : {}),
      url: `/services#${service.id}`,
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="services" lang={lang} />
      <ServicesClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
