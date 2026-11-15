import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { colourNames } from "@/mascot/palette";
import { MascotClient } from "@/mascot-ui/mascot-client";

import "@/app-shell/shell.css";
import "@/mascot-ui/mascot.css";

export const metadata: Metadata = {
  title: "Zin · the mascot — one formula, ten states, a colour per model",
  description:
    "A character drawn from a superellipse (n = 2.7), the letter Z on its chest, ten states fed by the agent's own events, one colour per provider, and a card you can keep as one SVG.",
  robots: { index: false, follow: false },
};

export default function MascotPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="mascot" />
      <MascotClient names={colourNames()} />
    </div>
  );
}
