import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { SequenceClient } from "@/sequence-ui/sequence-client";
import { STAGES } from "@/sequence/blueprint";
import { SEQ_COPY } from "@/sequence/copy";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/sequence-ui/sequence.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].sequence;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/sequence" },
  };
}

export const dynamic = "force-dynamic";

export default async function SequencePage() {
  const lang = await getLang();
  const copy = SEQ_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* The map is in the markup, not only in the client bundle: a crawler — and a browser with
   * JavaScript off — gets the six stages, the twelve e-mails and the writing time behind each one.
   * A diagram that only exists as pixels is a diagram half the web cannot read. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.ui.boardLabel,
    numberOfItems: STAGES.length,
    itemListElement: STAGES.map((stage, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: copy.stages[stage.id].name,
      description: copy.stages[stage.id].note,
      item: {
        "@type": "ItemList",
        numberOfItems: stage.emails.length,
        itemListElement: stage.emails.map((id, order) => ({
          "@type": "ListItem",
          position: order + 1,
          name: copy.emails[id].name,
          description: copy.emails[id].says,
        })),
      },
    })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="sequence" lang={lang} />
      <SequenceClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
