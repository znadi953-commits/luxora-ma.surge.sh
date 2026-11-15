import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { DirectoryClient } from "@/directory-ui/directory-client";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "Every page, in one place — Zin",
  description: "The whole site on a single page: every tool, grouped by what you are trying to do, with one search box.",
  robots: { index: false, follow: false },
};

export default function DirectoryPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="directory" />
      <DirectoryClient />
    </div>
  );
}
