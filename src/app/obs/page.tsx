import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ObsClient } from "@/obs-ui/obs-client";

import "@/app-shell/shell.css";
import "@/obs-ui/obs.css";

export const metadata: Metadata = {
  title: "Observability — what the agent actually did, and what it cost",
  description:
    "Every run as a waterfall: each tool's own duration and price, what came from the response cache, and a box where you ask your own telemetry a question in a sentence.",
  robots: { index: false, follow: false },
};

/* From the AWS observability diagram (brunch.co.kr/@topasvga/3721): logs, traces and metrics in one
 * place, then a model on top of them so the question "why was that slow" is a sentence, not a query.
 *
 * This page is the trace end of that loop. The collect step already existed — every run is stored
 * with its steps (src/agent/runs.ts); what was missing was the two numbers per step (how long, how
 * much) and a view that makes them readable. Both are here now, and the question box answers by
 * counting over the same rows (src/obs/telemetry.ts), not by asking a model to guess.
 */
export default function ObsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="runs" />
      <ObsClient />
    </div>
  );
}
