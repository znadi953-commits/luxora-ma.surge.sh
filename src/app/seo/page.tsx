import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SeoClient } from "@/seo-ui/seo-client";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/visual/audit-skin.css";
import "@/seo-ui/seo.css";

export const metadata: Metadata = {
  title: "SEO audit",
  description:
    "Crawl a page and score it on what search engines read: title, description, headings, images, schema, robots, sitemap and speed — then the phrases people search around it.",
  robots: { index: false, follow: false },
};

export default function SeoPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="seo" />
      <SeoClient />
    </div>
  );
}
