"use client";

import { useState } from "react";

import { AgentsClient } from "@/graph-ui/agents-client";
import { LoopClient } from "@/graph-ui/loop-client";

/* Two ways to look at the same runtime, one page.

   "Team" is the eight-node graph that answers one question and parks on approval.
   "Loop"  is the self-improving batch: fifteen workers, a fixed rubric, a coach, a registry.

   Only the open view mounts, so switching tabs costs nothing until it is looked at. */

export function AgentsViews({ store }: { store: string }) {
  const [view, setView] = useState<"team" | "loop">("team");
  return (
    <>
      <div className="agv-tabs" role="tablist" aria-label="Agent runtime views">
        <button type="button" role="tab" aria-selected={view === "team"} data-on={view === "team" ? "1" : "0"} onClick={() => setView("team")}>
          Agent team
        </button>
        <button type="button" role="tab" aria-selected={view === "loop"} data-on={view === "loop" ? "1" : "0"} onClick={() => setView("loop")}>
          The loop · grades itself, edits its own prompts
        </button>
        <span>{view === "team" ? "8 nodes · one goal · parks for approval" : "15 workers · fixed rubric · coach + registry"}</span>
      </div>
      {view === "team" ? <AgentsClient store={store} /> : <LoopClient store={store} />}
    </>
  );
}
