/* One system map, shared by the console and the runtime gate.
 * State describes implemented scope, never provider health. A separate execution report proves
 * what the deterministic checks actually ran; no logo in the reference poster is a capability. */

export const SYSTEM_GROUPS = ["architecture", "knowledge", "action", "assurance", "delivery"] as const;
export type SystemGroupId = (typeof SYSTEM_GROUPS)[number];

export const SYSTEM_CHECK_IDS = ["registry", "conversions", "mcp", "graph", "ceo", "rag", "eval", "loop", "gateway"] as const;
export type SystemCheckId = (typeof SYSTEM_CHECK_IDS)[number];

export const SYSTEM_CAPABILITIES = [
  { id: "single-agent", group: "architecture", state: "live", href: "/agent", evidence: ["src/app/api/agent/route.ts", "src/agent/tools.ts"], checks: ["registry", "gateway"] },
  { id: "multi-agent", group: "architecture", state: "live", href: "/ceo", evidence: ["src/ceo/catalog.ts", "src/graph/engine.ts", "src/graph/team.ts"], checks: ["graph", "ceo", "loop"] },
  { id: "model-router", group: "architecture", state: "live", href: "/router", evidence: ["src/router/engine.ts", "src/router/providers.ts"], checks: [] },
  { id: "memory", group: "knowledge", state: "partial", href: "/runs", evidence: ["src/agent/runs.ts", "src/mind/episode.ts", "src/skills/learn.ts"], checks: [] },
  { id: "rag", group: "knowledge", state: "live", href: "/rag", evidence: ["src/rag/pipeline.ts", "src/rag/bench.ts"], checks: ["rag"] },
  { id: "tools", group: "action", state: "live", href: "/convert", evidence: ["src/agent/tools.ts", "src/file-agent/formats.ts"], checks: ["registry", "conversions"] },
  { id: "protocols", group: "action", state: "partial", href: "/mcp", evidence: ["src/app/api/mcp/route.ts", "src/mcp/registry.ts"], checks: ["mcp"] },
  { id: "human", group: "action", state: "live", href: "/review", evidence: ["src/graph/team.ts", "src/review/store.ts"], checks: ["graph"] },
  { id: "observability", group: "assurance", state: "live", href: "/obs", evidence: ["src/agent/runs.ts", "src/obs/exporter.ts"], checks: [] },
  { id: "evaluation", group: "assurance", state: "live", href: "/eval", evidence: ["src/eval/graders.ts", "src/graph/loop.ts"], checks: ["eval", "loop"] },
  { id: "safety", group: "assurance", state: "live", href: "/security", evidence: ["src/gateway/guard.ts", "src/gateway/taint.ts"], checks: ["gateway"] },
  { id: "deployment", group: "delivery", state: "partial", href: "/architecture", evidence: ["next.config.ts", "src/graph/store.ts"], checks: [] },
] as const;

export type SystemCapabilityId = (typeof SYSTEM_CAPABILITIES)[number]["id"];
export type SystemState = "live" | "partial" | "external";
export type SystemCapability = (typeof SYSTEM_CAPABILITIES)[number];
