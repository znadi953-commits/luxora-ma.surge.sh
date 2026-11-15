import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { UnderstandClient } from "@/understand-ui/understand-client";

import "@/app-shell/shell.css";
import "@/understand-ui/understand.css";

export const metadata: Metadata = {
  title: "Understand a website or a repository",
  description:
    "Paste any address — a website, or a public GitHub repository — and get a map of it: the pages and the links between them, what it is built with, what is missing, and a reading order.",
  robots: { index: false, follow: false },
};

export default async function UnderstandPage({ searchParams }: { searchParams: Promise<{ repo?: string; site?: string }> }) {
  const params = await searchParams;
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="understand" />
      <UnderstandClient initialRepo={(params.repo ?? "").slice(0, 120)} initialSite={(params.site ?? "").slice(0, 300)} />
    </div>
  );
}
