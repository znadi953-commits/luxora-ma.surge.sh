import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ReelsFactoryClient } from "@/app-shell/reels-factory-client";

/* /admin/reels — Zin Reels Factory : l'« usine à Reels 9:16 » du studio.
   Analyse des sous-titres (LLM du studio ou sélecteur déterministe) → cut list
   + captions + render.sh ; le rendu lui-même se fait en local/runner (ffmpeg),
   jamais dans une fonction serverless. Réservé au propriétaire (admin). */

export const metadata: Metadata = {
  title: "Zin Reels Factory — Cut list 9:16",
  description: "Colle les sous-titres d'une vidéo longue : moments 15–45 s scorés, hooks, captions, package prêt pour un rendu ffmpeg local (1080×1920, −14 LUFS).",
  robots: { index: false, follow: false },
};

export default function ReelsFactoryPage() {
  return (
    <div className={shellFont.variable} style={{ background: "#0d0f14", minHeight: "100dvh" }}>
      <AppNav current="admin" />
      <ReelsFactoryClient />
    </div>
  );
}
