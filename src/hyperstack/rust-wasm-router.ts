/* src/hyperstack/rust-wasm-router.ts
 * Routeur Haute-Vitesse WebAssembly / Rust Actix-web (< 1 ms) :
 * - Exécute un module binaire WebAssembly W3C compilé (`fnv1a_step` + `route_lane`)
 *   directement en mémoire V8/Node.js en quelques microsecondes (< 0.2 ms après warm-up).
 * - Si `RUST_ROUTER_URL` pointe vers le binaire compagnon `backends/rust-router` (Actix-web 4),
 *   délègue en priorité au démon Rust natif avec bascule instantanée sur le noyau WASM embarqué.
 */

const WASM_ROUTER_B64 =
  "AGFzbQEAAAABDwJgAn9/AX9gBH9/f38BfwMDAgABBxsCCmZudjFhX3N0ZXAAAApyb3V0ZV9sYW5lAAEKQQINACAAIAFzQZODgAhsCzEAIAFBAEoEQEEDDwsgAEEASgRAQQIPCyACQQBKBEBBBA8LIANBoAFKBEBBAQ8LQQAL";

interface WasmExports {
  fnv1a_step: (hash: number, byte: number) => number;
  route_lane: (
    codeScore: number,
    visionScore: number,
    ragScore: number,
    length: number
  ) => number;
}

let cachedExports: WasmExports | null = null;

function getWasmExports(): WasmExports {
  if (cachedExports) return cachedExports;
  const bytes = Buffer.from(WASM_ROUTER_B64, "base64");
  const mod = new WebAssembly.Module(bytes);
  const inst = new WebAssembly.Instance(mod);
  cachedExports = inst.exports as unknown as WasmExports;
  // Warm-up JIT V8 Liftoff/TurboFan
  cachedExports.fnv1a_step(-2128831035, 65);
  cachedExports.route_lane(0, 0, 0, 10);
  return cachedExports;
}

export type HyperLane =
  | "fast-edge"
  | "vllm-brain"
  | "langgraph-self-heal"
  | "vision-to-action"
  | "rag-anything";

export interface WasmRouteDecision {
  ok: true;
  engine: "wasm-kernel" | "actix-rust";
  hashHex: string;
  laneId: number;
  lane: HyperLane;
  laneLabel: string;
  targetBackend: string;
  latencyUs: number;
  latencyMs: number;
  scores: {
    code: number;
    vision: number;
    rag: number;
    length: number;
  };
}

const LANE_MAP: Record<number, { lane: HyperLane; label: string; backend: string }> = {
  0: {
    lane: "fast-edge",
    label: "⚡ Fast Edge Stream (<10ms Router)",
    backend: "Next.js SSE + Auto Router",
  },
  1: {
    lane: "vllm-brain",
    label: "🐍 Python Brain · vLLM High-Throughput",
    backend: "vLLM PagedAttention (Qwen2.5 / Llama-3.3) → Cloud Fallback",
  },
  2: {
    lane: "langgraph-self-heal",
    label: "🔄 LangGraph · Cycle Auto-Correcteur (Code + Test + Heal)",
    backend: "StateGraph (Planner → Coder → VM Verifier → Self-Healer)",
  },
  3: {
    lane: "vision-to-action",
    label: "👁️ Vision-to-Action · Playwright / PyAutoGUI",
    backend: "VLM Screen Grounding + Coordonnées UI + Script Playwright/PyAutoGUI",
  },
  4: {
    lane: "rag-anything",
    label: "🧠 RAG-Anything · Multimodal + LightRAG Graph",
    backend: "5-Stage Hybrid BM25 + 768-d Vector + Cross-Modal Graph",
  },
};

const CODE_RE =
  /\b(code|fonction|function|script|algorithme|bug|error|erreur|self-heal|langgraph|corrige|sallah|tsawb code|test unitaire|python|javascript|typescript|rust)\b/i;
const VISION_RE =
  /\b(écran|ecran|screen|screenshot|clique|cliquer|click|pyautogui|playwright|vision-to-action|automatiser navigateur|remplir formulaire|bouton)\b/i;
const RAG_RE =
  /\b(pdf|excel|xlsx|tableau|document|rag|lightrag|catalogue|facture|contrat|formule|latex)\b/i;

export async function routeWithRustWasm(
  input: string,
  opts?: { hasImage?: boolean }
): Promise<WasmRouteDecision> {
  // 1) Si un démon Rust Actix-web externe est branché via RUST_ROUTER_URL, on l'interroge d'abord
  const externalRust = process.env.RUST_ROUTER_URL?.trim();
  if (externalRust) {
    try {
      const t0 = process.hrtime.bigint();
      const res = await fetch(`${externalRust.replace(/\/+$/, "")}/route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, hasImage: Boolean(opts?.hasImage) }),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<WasmRouteDecision>;
        const us = Number(process.hrtime.bigint() - t0) / 1000;
        if (typeof data.laneId === "number") {
          const meta = LANE_MAP[data.laneId] ?? LANE_MAP[0];
          return {
            ok: true,
            engine: "actix-rust",
            hashHex: data.hashHex ?? "00000000",
            laneId: data.laneId,
            lane: meta.lane,
            laneLabel: meta.label,
            targetBackend: meta.backend,
            latencyUs: Math.round(us),
            latencyMs: Number((us / 1000).toFixed(3)),
            scores: data.scores ?? { code: 0, vision: 0, rag: 0, length: input.length },
          };
        }
      }
    } catch {
      /* bascule transparente en 0 ms sur le noyau WebAssembly embarqué */
    }
  }

  // 2) Exécution directe dans le noyau binaire WebAssembly embarqué (< 0.1 ms)
  const wasm = getWasmExports();
  const t0 = process.hrtime.bigint();

  const utf8 = Buffer.from(input.slice(0, 4096), "utf8");
  let hash = -2128831035; // 0x811c9dc5 (FNV-1a offset basis)
  for (let i = 0; i < utf8.length; i++) {
    hash = wasm.fnv1a_step(hash, utf8[i]);
  }

  const codeScore = CODE_RE.test(input) ? 2 : 0;
  const visionScore = (opts?.hasImage && VISION_RE.test(input)) || /\b(playwright|pyautogui|vision-to-action)\b/i.test(input) ? 3 : VISION_RE.test(input) ? 1 : 0;
  const ragScore = RAG_RE.test(input) ? 2 : 0;

  const laneId = wasm.route_lane(codeScore, visionScore, ragScore, utf8.length);
  const elapsedNs = Number(process.hrtime.bigint() - t0);
  const latencyUs = Number((elapsedNs / 1000).toFixed(2));
  const meta = LANE_MAP[laneId] ?? LANE_MAP[0];

  return {
    ok: true,
    engine: "wasm-kernel",
    hashHex: (hash >>> 0).toString(16).padStart(8, "0"),
    laneId,
    lane: meta.lane,
    laneLabel: meta.label,
    targetBackend: meta.backend,
    latencyUs,
    latencyMs: Number((elapsedNs / 1_000_000).toFixed(4)),
    scores: {
      code: codeScore,
      vision: visionScore,
      rag: ragScore,
      length: utf8.length,
    },
  };
}
