import type { Metadata } from "next";

import { apexBrief, buildMap } from "@/apex/map";
import { ApexClient } from "@/apex-ui/apex-client";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";

import "@/apex-ui/apex.css";
import "@/app-shell/shell.css";

/* The face of Zin: fourteen real nodes around a lit core, a microphone instead of a text box.
   The numbers on the left are read from the code (tools, skills, radar, providers) — not typed
   into a page. */

export const metadata: Metadata = {
  title: "Zin face — talk to the agent with your voice",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function ApexPage() {
  const map = buildMap();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="apex" />
      <ApexClient map={map} brief={apexBrief(map)} />
    </div>
  );
}
