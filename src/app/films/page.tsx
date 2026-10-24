import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { getPricing } from "@/db/settings";
import { FilmsClient } from "@/films-ui/films-client";

import "@/app-shell/shell.css";
import "@/films-ui/films.css";

export const metadata: Metadata = { title: "Film styles", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function FilmsPage() {
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="films" />
      <FilmsClient siteCost={pricing.costs.site} />
    </div>
  );
}
