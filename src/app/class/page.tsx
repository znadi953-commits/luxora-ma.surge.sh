import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ClassClient } from "@/class-ui/class-client";

import "@/app-shell/shell.css";
import "@/class-ui/class.css";

export const metadata: Metadata = {
  title: "Class",
  description:
    "A topic becomes a whole class: slides, a teacher's narration read out loud, AI classmates asking the real questions, and a quiz that explains every answer.",
  robots: { index: false, follow: false },
};

export default function ClassPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="class" />
      <ClassClient />
    </div>
  );
}
