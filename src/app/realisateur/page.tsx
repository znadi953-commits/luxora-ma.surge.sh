import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";

import { RealisateurClient } from "@/realisateur-ui/realisateur-client";

import "@/app-shell/shell.css";

/* /realisateur — Zin Réalisateur · وكيل الفيديو الواحد (خلف التسجيل).
   فكرة / prompt / رابط / PDF → fiche + فيلم على canvas + pack publication — كيتعلم من réalisations السابقة (localStorage). */

export const metadata: Metadata = {
  title: "Zin Réalisateur — من الفكرة حتى الفيلم كامل",
  description:
    "وكيل الفيديو الواحد ديال الاستوديو: فكرة · prompt · رابط فيديو · PDF — كيقرأ المصدر، كيختار الـ look من 157 style، كيبني الفيلم كامل (hook → pack publication) ويتصجل هنا مباشرة كـ MP4.",
  robots: { index: false, follow: false },
};

export default function RealisateurPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="realisateur" />
      <RealisateurClient />
    </div>
  );
}
