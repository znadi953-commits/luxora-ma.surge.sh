import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { LearnClient } from "@/learn-ui/learn-client";

import "@/app-shell/shell.css";
import "@/learn-ui/learn.css";

export const metadata: Metadata = {
  title: "Learn anything · a real path",
  description:
    "Write a goal: seven free curricula (roadmap.sh, awesome, Build your own X, System Design Primer, OpenAI Cookbook, the free-programming-books list and the coding-interview study plan) are read live and turned into one ordered path of real links.",
  robots: { index: false, follow: false },
};

export default function LearnPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="learn" />
      <LearnClient />
    </div>
  );
}
