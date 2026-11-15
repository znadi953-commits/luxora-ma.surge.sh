/* The exporter from the observability diagram, at the size this studio actually has.
 *
 * The AWS slide puts a small HTTP endpoint beside every workload — `SLURM_exporter :8080`,
 * `DCGM_exporter :9400`, `EFA_node_exporter :9100` — each one turning the machine's own numbers
 * into text that Prometheus scrapes, and Managed Grafana reads. Nobody opens a session to read a
 * dashboard; the dashboard reads the endpoint.
 *
 * We have no SLURM and no GPU nodes. What we do have is the same shape: counters that are only
 * meaningful over time (runs, failed steps, milliseconds per tool, cache hits, refused calls), and a
 * page that shows one instance of them. This file is the endpoint: **one text format, no HTML, no
 * session**, so any monitor — Prometheus, Grafana, a shell script with curl — can read the studio
 * without a browser and without a person's data in it.
 *
 * The format is the Prometheus text exposition (v0.0.4), which is a few lines of rules:
 *   # HELP name one line of what it is
 *   # TYPE name counter|gauge
 *   name{label="value"} 12.5
 * Serialisation only — the query lives in `agentTotals()` (src/agent/runs.ts), the guard in the
 * route. This function is pure so the audit can check every line of what it writes.
 */

export type CacheNumbers = {
  entries: number;
  hits: number;
  misses: number;
  sets: number;
  evictions: number;
  hitRate: number;
};

export type ThreatNumbers = {
  scanned: number;
  injections: number;
  secrets: number;
  exfiltrations: number;
  metadata: number;
  fenced: number;
};

export type MetricsSnapshot = {
  runs: number;
  steps: number;
  failed: number;
  cost: number;
  judged: number;
  wrong: number;
  tools: { tool: string; n: number; failed: number; ms: number; cost: number }[];
  cache: CacheNumbers;
  threats: ThreatNumbers;
  /** leaderboard reads that failed — should be 0 */
  boardFailures?: number;
  /** mean critic score per model, when the runs have any */
  models?: { model: string; n: number; grade: number; ms: number }[];
  /** runs whose checkpoint failed to write (a silent gap is the worst kind) */
  storeFailures?: number;
  /** when the snapshot was taken — a monitor that stops seeing this move knows we are down */
  at?: Date;
};

/** A Prometheus label value: quotes and newlines escaped, everything else left alone. */
function label(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

/** Metric names are ours, but a tool name comes from the tool table: keep it to [a-zA-Z0-9_]. */
function metricName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, "_");
}

const num = (value: number): string => (Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : "0");

export function metricsText(snapshot: MetricsSnapshot): string {
  const lines: string[] = [];
  const metric = (name: string, type: "counter" | "gauge", help: string, samples: string[]) => {
    lines.push(`# HELP ${name} ${help}`);
    lines.push(`# TYPE ${name} ${type}`);
    lines.push(...samples);
  };

  metric("zin_up", "gauge", "1 when this exporter answered.", ["zin_up 1"]);
  metric("zin_scrape_timestamp_seconds", "gauge", "When this snapshot was built.", [
    `zin_scrape_timestamp_seconds ${num((snapshot.at ?? new Date()).getTime() / 1000)}`,
  ]);

  metric("zin_run_store_failures_total", "counter", "Runs whose checkpoint failed to write — should be 0.", [
    `zin_run_store_failures_total ${num(snapshot.storeFailures ?? 0)}`,
  ]);
  metric("zin_runs_total", "counter", "Runs the agent finished and stored, all accounts.", [
    `zin_runs_total ${num(snapshot.runs)}`,
  ]);
  metric("zin_steps_total", "counter", "Tool steps across every stored run.", [
    `zin_steps_total ${num(snapshot.steps)}`,
  ]);
  metric("zin_steps_failed_total", "counter", "Tool steps that ended in an error.", [
    `zin_steps_failed_total ${num(snapshot.failed)}`,
  ]);
  metric("zin_points_spent_total", "counter", "Points charged for tool steps.", [
    `zin_points_spent_total ${num(snapshot.cost)}`,
  ]);
  metric("zin_verdicts_total", "counter", "Runs a person judged, by verdict.", [
    `zin_verdicts_total{verdict="good"} ${num(Math.max(0, snapshot.judged - snapshot.wrong))}`,
    `zin_verdicts_total{verdict="wrong"} ${num(snapshot.wrong)}`,
  ]);

  metric(
    "zin_tool_calls_total",
    "counter",
    "Calls per tool across every stored run.",
    snapshot.tools.length ? snapshot.tools.map((tool) => `zin_tool_calls_total{tool="${label(metricName(tool.tool))}"} ${num(tool.n)}`) : ["zin_tool_calls_total 0"],
  );
  metric(
    "zin_tool_failures_total",
    "counter",
    "Failed calls per tool.",
    snapshot.tools.filter((tool) => tool.failed > 0).map((tool) => `zin_tool_failures_total{tool="${label(metricName(tool.tool))}"} ${num(tool.failed)}`),
  );
  metric(
    "zin_tool_milliseconds_total",
    "counter",
    "Time spent inside each tool, in milliseconds.",
    snapshot.tools.map((tool) => `zin_tool_milliseconds_total{tool="${label(metricName(tool.tool))}"} ${num(tool.ms)}`),
  );

  metric(
    "zin_model_board_failures_total",
    "counter",
    "Reads of the per-model scores that failed — should be 0.",
    [`zin_model_board_failures_total ${num(snapshot.boardFailures ?? 0)}`],
  );
  metric(
    "zin_model_grade",
    "gauge",
    "Mean critic score per model over graded runs, 0 to 100.",
    (snapshot.models ?? []).map((model) => `zin_model_grade{model="${label(metricName(model.model))}"} ${num(model.grade)}`),
  );
  metric(
    "zin_model_runs_total",
    "counter",
    "Graded runs per model.",
    (snapshot.models ?? []).map((model) => `zin_model_runs_total{model="${label(metricName(model.model))}"} ${num(model.n)}`),
  );

  metric("zin_cache_entries", "gauge", "Entries held by the response cache in this process.", [
    `zin_cache_entries ${num(snapshot.cache.entries)}`,
  ]);
  metric("zin_cache_hits_total", "counter", "Tool calls answered from the cache.", [
    `zin_cache_hits_total ${num(snapshot.cache.hits)}`,
  ]);
  metric("zin_cache_misses_total", "counter", "Tool calls that had to be run.", [
    `zin_cache_misses_total ${num(snapshot.cache.misses)}`,
  ]);
  metric("zin_cache_evictions_total", "counter", "Entries dropped to stay under the bound.", [
    `zin_cache_evictions_total ${num(snapshot.cache.evictions)}`,
  ]);
  metric("zin_cache_hit_ratio", "gauge", "Hits over all lookups, 0 to 1.", [
    `zin_cache_hit_ratio ${num(snapshot.cache.hitRate / 100)}`,
  ]);

  metric("zin_guard_blocked_total", "counter", "Tool calls refused before they left, by reason.", [
    `zin_guard_blocked_total{reason="exfiltration"} ${num(snapshot.threats.exfiltrations)}`,
    `zin_guard_blocked_total{reason="metadata"} ${num(snapshot.threats.metadata)}`,
  ]);
  metric("zin_guard_findings_total", "counter", "Things found in text that came from outside.", [
    `zin_guard_findings_total{kind="injection"} ${num(snapshot.threats.injections)}`,
    `zin_guard_findings_total{kind="secret"} ${num(snapshot.threats.secrets)}`,
  ]);
  metric("zin_guard_scanned_total", "counter", "Tool outputs that went through the guard.", [
    `zin_guard_scanned_total ${num(snapshot.threats.scanned)}`,
  ]);

  return `${lines.join("\n")}\n`;
}
