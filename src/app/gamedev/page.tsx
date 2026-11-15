import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { GamedevClient } from "@/gamedev-ui/gamedev-client";

import "@/app-shell/shell.css";
import "@/gamedev-ui/gamedev.css";

export const metadata: Metadata = {
  title: "Game dev skills · 76 skills, 12 engines",
  description:
    "76 game-development skills and a router (Godot, Unity, Unreal, Ebitengine, Bevy, Phaser, PixiJS, three.js, Defold, LÖVE, pygame, Roblox), read live from awesome-gamedev-agent-skills (Apache-2.0) and opened inside Zin.",
  robots: { index: false, follow: false },
};

export default function GamedevPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="gamedev" />
      <GamedevClient />
    </div>
  );
}
