import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { StockClient } from "@/stock-ui/stock-client";

import "@/app-shell/shell.css";
import "@/stock-ui/stock.css";

export const metadata: Metadata = {
  title: "Footage",
  description:
    "Real clips from Internet Archive, Wikimedia Commons and NASA — free, no key — sent straight to the montage editor.",
  robots: { index: false, follow: false },
};

export default function StockPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="stock" />
      <StockClient />
    </div>
  );
}
