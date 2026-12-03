import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { AdStudioClient } from "@/adstudio-ui/ad-studio-client";

import "@/app-shell/shell.css";
import "@/adstudio-ui/ad-studio.css";

export const metadata: Metadata = {
  title: "Ad Studio — annonces, landing pages et shorts",
  description: "Un brief produit devient des annonces, une landing page exportable, des prompts photo et des scripts de vidéos courtes 9:16, générés ici même.",
  robots: { index: false, follow: false },
};

export default function AdStudioPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="ad-studio" />
      <AdStudioClient />
    </div>
  );
}
