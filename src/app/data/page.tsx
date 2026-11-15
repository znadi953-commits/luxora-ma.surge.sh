import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { DataClient } from "@/data-ui/data-client";

import "@/app-shell/shell.css";
import "@/data-ui/data.css";

export const metadata: Metadata = {
  title: "Backend",
  description:
    "Give a page built in the chat a real backend: a public REST endpoint, an API key and JSON records, with no account and no install.",
  robots: { index: false, follow: false },
};

export default function DataPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="data" />
      <DataClient />
    </div>
  );
}
