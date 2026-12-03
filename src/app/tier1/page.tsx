import type { Metadata } from "next";
import { shellFont } from "@/app-shell/font";
import { PAGE_META } from "@/i18n/meta";
import { getLang } from "@/i18n/server";
import { Tier1Client } from "@/tier1-ui/tier1-client";
import "@/app-shell/shell.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const meta = PAGE_META[lang].tier1;
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: "/tier1" },
  };
}

export default function Tier1Page() {
  return (
    <div className={`${shellFont.variable} z-shell`}>
      <Tier1Client />
    </div>
  );
}
