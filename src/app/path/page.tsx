import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { PathClient } from "@/path-ui/path-client";

import "@/app-shell/shell.css";
import "@/path-ui/path.css";
import "@/visual/visual.css";

export const metadata: Metadata = {
  title: "The 50-step AI path",
  description:
    "Fifty steps from 'what is AI' to a thing you shipped: one action each, a free resource that teaches it, and the page on this site where you do it.",
  robots: { index: false, follow: false },
};

export default function PathPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="learn" />
      <PathClient />
    </div>
  );
}
