import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { DIAGNOSTIC_COPY } from "@/diagnostic/copy";
import { DiagnosticClient } from "@/diagnostic-ui/diagnostic-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/diagnostic-ui/diagnostic.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].diagnostic;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/diagnostic" },
  };
}

export const dynamic = "force-dynamic";

export default async function DiagnosticPage() {
  const lang = await getLang();
  const copy = DIAGNOSTIC_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The page's promise, in the markup: three agents, and what each one is allowed to do. A visitor
   * who reads the HTML before pressing anything should already know that the scan is read-only. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: copy.ui.title,
    applicationCategory: "SecurityApplication",
    operatingSystem: "web",
    description: copy.ui.lead,
    offers: { "@type": "Offer", price: "0", priceCurrency: "MAD" },
    featureList: copy.ui.agents.map((agent) => `${agent.name} — ${agent.line}`),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="diagnostic" lang={lang} />
      <DiagnosticClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
