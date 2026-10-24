import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { GameClient } from "@/game-ui/game-client";

import "@/app-shell/shell.css";
import "@/game-ui/game.css";

export const metadata: Metadata = {
  title: "Zin Ops",
  description: "A free 3D wave shooter that runs in the browser: three.js arena, automatic rifle, endless waves. Nothing to install.",
  robots: { index: false, follow: false },
};

export default function GamePage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="games" />
      <GameClient />
    </div>
  );
}
