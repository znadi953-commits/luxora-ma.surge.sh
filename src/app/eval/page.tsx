import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { EvalClient } from "@/eval-ui/eval-client";

import "@/app-shell/shell.css";
import "@/eval-ui/eval.css";

export const metadata: Metadata = {
  title: "The scale — what a good answer has to pass here",
  description:
    "Eight checks a machine can settle with no model: the script of the answer, an answerable shape, every price traceable to a tool, calibration, steps, safety, quotations and links. Paste any model's answer and read what it loses.",
  robots: { index: false, follow: false },
};

/* /eval — the scale.
 *
 * Every other page on this site is a claim; this one is the measurement. It exists because "our agent
 * is better" is worth nothing without a number, and because the failures people complain about in
 * Claude and ChatGPT are mostly checkable without a model at all: an invented price has no source, a
 * drifted language has the wrong script, a refusal of a fair question is visible in the first line.
 *
 * Two halves. The top weighs the scale itself against a golden set of known-good and known-bad
 * answers — if it ever stops catching the bad ones, the page says so. The bottom grades this
 * account's own runs against the tool output they were written from, and takes any answer a person
 * brings from elsewhere.
 */
export default function EvalPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="runs" />
      <EvalClient />
    </div>
  );
}
