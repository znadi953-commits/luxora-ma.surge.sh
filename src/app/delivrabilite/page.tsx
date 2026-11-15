import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { DeliverabilityClient } from "@/tools-ui/deliverability-client";
import { DELIVER_COPY } from "@/tools/deliverability-copy";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/tools-ui/tools.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].deliverability;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/delivrabilite" },
  };
}

export const dynamic = "force-dynamic";

export default async function DeliverabilityPage() {
  const lang = await getLang();
  const copy = DELIVER_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The four checks are in the markup, not only in the bundle: the page has to explain itself to a
   * crawler and to a visitor whose browser blocks the request. The tool fills the records in. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: copy.ui.title,
    description: copy.ui.lead,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "MAD" },
    featureList: Object.values(copy.checks).map((check) => check.name),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="delivrabilite" lang={lang} />
      <DeliverabilityClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
