import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { StudyClient } from "@/study-ui/study-client";

import "@/app-shell/shell.css";
import "@/study-ui/study.css";

export const metadata: Metadata = {
  title: "Study",
  description:
    "A link or a document becomes a study vault — map, notes, traps — and a tutor that quizzes you four questions a round and tracks what you know per concept.",
  robots: { index: false, follow: false },
};

export default function StudyPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="study" />
      <StudyClient />
    </div>
  );
}
