import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { AnimateLab } from "@/motion-lab/animate-lab";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "Animate — the animation agent's presets",
  description:
    "Eighteen camera moves, the reference-remake flow and the explainer formats, each written as the exact prompt a video model obeys — then rendered free on open models.",
  robots: { index: false, follow: false },
};

export default function AnimatePage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="animate" />
      <AnimateLab />
    </div>
  );
}
