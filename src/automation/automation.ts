/* L'automatisation — the seven layers that separate a demo from something that runs for a year.
 *
 * The screenshots clients send are all the same shape: trigger → action → action → post. They run
 * once, on a laptop, in front of a camera. What nobody draws is the part that decides whether the
 * thing still works on a Tuesday in March: the error branch, the idempotency key, the alert, the
 * watchdog for silence, the cost per run, and the human gate in front of anything that leaves the
 * building.
 *
 * So this file is the ladder, and the toggle on the page is the point: two layers make a demo, seven
 * make a system. The words are in copy.ts, three languages, exhaustive — a layer added here and not
 * named there does not compile.
 */

export type LayerId = "trigger" | "actions" | "errors" | "retry" | "alert" | "trace" | "gate";

export type Layer = {
  id: LayerId;
  /** present in the naive demo everyone posts */
  inDemo: boolean;
};

export const LAYERS: Layer[] = [
  { id: "trigger", inDemo: true },
  { id: "actions", inDemo: true },
  { id: "errors", inDemo: false },
  { id: "retry", inDemo: false },
  { id: "alert", inDemo: false },
  { id: "trace", inDemo: false },
  { id: "gate", inDemo: false },
];

export const DEMO_COUNT = LAYERS.filter((layer) => layer.inDemo).length;
export const TOTAL_COUNT = LAYERS.length;

export type CaseId = "receipt" | "meta" | "quote";

/** Three cases we can write down honestly: no invented client, no invented number. */
export const CASES: { id: CaseId }[] = [{ id: "receipt" }, { id: "meta" }, { id: "quote" }];

export type QuestionId = "q1" | "q2" | "q3" | "q4" | "q5" | "q6";

export const QUESTIONS: QuestionId[] = ["q1", "q2", "q3", "q4", "q5", "q6"];

export type RefusalId = "scrape" | "posting" | "noGate";

/** The three things these templates sell that we will not build. */
export const REFUSALS: { id: RefusalId }[] = [{ id: "scrape" }, { id: "posting" }, { id: "noGate" }];
