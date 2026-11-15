import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { GUIDE_COPY } from "@/guide/copy";
import { ISSUES, MODES, WAYS } from "@/guide/guide";
import { GuideClient } from "@/guide-ui/guide-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/guide-ui/guide.css";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].guide;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/guide" },
  };
}

export const dynamic = "force-dynamic";

export default async function GuidePage() {
  const lang = await getLang();
  const copy = GUIDE_COPY[lang];
  const rtl = dirOf(lang) === "rtl";

  /* A quick reference sheet has to be readable with JavaScript off — that is the whole point of a
   * sheet you print. The five blocks, the four ways, the five modes and the three fixes are all in
   * the markup; the one control (the annotated mock-up) only switches which explanation is loud. */
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: copy.ui.title,
    description: copy.ui.subtitle,
    totalTime: "PT2M",
    step: [
      ...WAYS.map((id, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: copy.talk.ways[id].name,
        text: copy.talk.ways[id].line,
      })),
      ...MODES.map((id, index) => ({
        "@type": "HowToStep",
        position: WAYS.length + index + 1,
        name: copy.modes.rows[id].name,
        text: copy.modes.rows[id].line,
      })),
    ],
    tool: ISSUES.map((id) => ({ "@type": "HowToTool", name: copy.issues.cols[id].name })),
  };

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="guide" lang={lang} />
      <GuideClient lang={lang} />
      <SiteFooter lang={lang} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </div>
  );
}
