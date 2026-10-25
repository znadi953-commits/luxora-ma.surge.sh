import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SkillsClient } from "@/skills-ui/skills-client";

import "@/app-shell/shell.css";
import "@/skills-ui/skills.css";

export const metadata: Metadata = {
  title: "Skills",
  description:
    "The briefs Zin's agent loads before a founder, design, build or learning job — the founder stack, Apple HIG, Material 3, WCAG 2.2, proof before done, and the study vault.",
  robots: { index: false, follow: false },
};

export default function SkillsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="skills" />
      <SkillsClient />
    </div>
  );
}
