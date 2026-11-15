import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { scanSkill } from "@/quality/skill-scan";
import { SKILLS } from "@/skills/library";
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
  /* Every brief is scanned before it is offered: these are instructions an agent will follow, so
     they are read the way code is read. Deterministic, no model, no key — the same page always
     reports the same result, and a brief that starts carrying an injection or an exfiltration
     line shows up here instead of being trusted by default. */
  const scans = SKILLS.map((skill) => ({ id: skill.id, name: skill.name, ...scanSkill(skill.brief) }));
  const flagged = scans.filter((scan) => scan.risk > 0);
  const summary = {
    total: scans.length,
    flagged: flagged.map((scan) => ({ id: scan.id, name: scan.name, risk: scan.risk, verdict: scan.verdict, findings: scan.findings.map((finding) => finding.title) })),
    rules: scans[0]?.coverage.rules ?? 0,
    categories: scans[0]?.coverage.categories ?? 0,
  };

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="skills" />
      <SkillsClient safety={summary} />
    </div>
  );
}
