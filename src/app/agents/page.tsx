import type { Metadata } from "next";

import { AgentsViews } from "@/graph-ui/agents-views";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { checkpointStoreKind } from "@/graph/store";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/graph-ui/agents.css";
import "@/graph-ui/loop.css";

/* /agents — the team as a graph, running for real.
 *
 * Not a prompt with a personality: a state machine whose nodes are specialists, whose edges are a
 * policy over the shared state, and whose every step is checkpointed. The page draws what the
 * server streams — the lit node, the tool call, the millisecond, the question the run is parked on
 * — and the same checkpoints are what the history list reads back.
 *
 * The runtime lives in src/graph/ (engine, checkpointer, team). The model is the studio's own free
 * router; the Dry run switch swaps in a scripted one so the machinery can be seen and tested
 * without spending a token.
 */

export const metadata: Metadata = {
  title: "Agent team",
  description:
    "Two runtimes, our own code: an eight-node team (planner, researcher, worker, critic, writer) that parks on approval, and a self-improving loop of fifteen workers graded against a fixed rubric with a coach that edits prompts and a registry that rolls back what performs worse.",
  robots: { index: true, follow: true },
};

export default function AgentsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="agents" />
      <AgentsViews store={checkpointStoreKind()} />
      <SiteFooter />
    </div>
  );
}
