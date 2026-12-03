import { unauthorized, userFromRequest } from "@/auth/current";
import { listProposals } from "@/router/action-proposals";
import { listMemories } from "@/router/chat-memory";
import {
  analyzeTelemetry, antiEntropyReport, buildStateExport, convertUnit, digitalTwin, launchPlan, mockData, roiCalc, scanCode,
  estimateBatteryLife, modeFor, scanInjection, screenEthics, simulate, simulateWorld, translateData,
  type EnergyInput, type EntropyInput, type Scenario, type Telemetry, type TwinInput,
} from "@/router/frontier";

/* /api/frontier — capacités 16-40 LIVRABLES (token 103) : télémétrie et
   énergie d'appareils, simulation probabiliste, écrans éthique/injection,
   mode de fonctionnement, et export portable de l'état de l'utilisateur.
   Tout est déterministe ; aucun actionneur n'est déclenché ici. */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const [memories, proposals] = await Promise.all([listMemories(user.id), listProposals(user.id, 50)]);
  return Response.json({
    export: buildStateExport(
      memories.map((m) => ({ text: m.text, created_at: m.created_at })),
      proposals.map((p) => ({ text: `${p.kind} — ${p.target} : ${p.detail}`, risk: p.risk, status: p.status, created_at: p.created_at })),
    ),
  });
}

export async function POST(request: Request) {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as {
    kind?: string; telemetry?: Telemetry; energy?: EnergyInput;
    base?: number; scenarios?: Scenario[]; text?: string;
    twin?: TwinInput; entropy?: EntropyInput; steps?: number;
    input?: string; to?: "csv" | "json" | "kv";
    value?: number; from?: string; unitTo?: string;
    code?: string; revenueMad?: number; costsMad?: number; hours?: number; hourlyRateMad?: number; product?: string; count?: number; url?: string;
  };
  switch (body.kind) {
    case "telemetry":
      return Response.json({ report: analyzeTelemetry(body.telemetry ?? {}) });
    case "energy":
      if (!body.energy) return Response.json({ error: "energy requis" }, { status: 400 });
      return Response.json({ estimate: estimateBatteryLife(body.energy) });
    case "simulate":
      return Response.json({ simulation: simulate(body.base ?? 0, body.scenarios ?? []) });
    case "ethics":
      return Response.json({ verdict: screenEthics(body.text ?? "") });
    case "injection":
      return Response.json({ scan: scanInjection(body.text ?? "") });
    case "mode":
      return Response.json({ mode: modeFor(body.text ?? "") });
    case "twin":
      if (!body.twin) return Response.json({ error: "twin requis" }, { status: 400 });
      return Response.json({ twin: digitalTwin(body.twin) });
    case "entropy":
      if (!body.entropy) return Response.json({ error: "entropy requis" }, { status: 400 });
      return Response.json({ report: antiEntropyReport(body.entropy) });
    case "world":
      return Response.json({ world: simulateWorld(body.steps ?? 50) });
    case "translate":
      return Response.json({ translation: translateData(body.input ?? "", body.to ?? "json") });
    case "mock":
      return Response.json({ data: mockData(body.text === "orders" ? "orders" : "users", Math.min(50, body.count ?? 5)) });
    case "vuln":
      return Response.json({ scan: scanCode(body.code ?? "") });
    case "roi":
      return Response.json({ roi: roiCalc({ revenueMad: body.revenueMad ?? 0, costsMad: body.costsMad ?? 0, hours: body.hours ?? 0, hourlyRateMad: body.hourlyRateMad ?? 0 }) });
    case "launch":
      return Response.json({ plan: launchPlan(body.product ?? "") });
    case "perf": {
      if (!body.url) return Response.json({ error: "url requise" }, { status: 400 });
      const started = Date.now();
      try {
        const r = await fetch(body.url, { signal: AbortSignal.timeout(15_000), redirect: "follow" });
        const buf = await r.arrayBuffer();
        return Response.json({ perf: { status: r.status, ms: Date.now() - started, bytes: buf.byteLength, note: "Mesure serveur unique (TTFB+corps) : indicative, pas un audit Core Web Vitals complet." } });
      } catch {
        return Response.json({ perf: { status: 0, ms: Date.now() - started, bytes: 0, note: "URL injoignable depuis le serveur." } });
      }
    }
    case "unit":
      return Response.json({ converted: convertUnit(body.value ?? 0, body.from ?? "", body.unitTo ?? "") });
    default:
      return Response.json({ error: "kind inconnu (telemetry|energy|simulate|ethics|injection|mode|twin|entropy|world|translate|unit|mock|vuln|roi|launch|perf)" }, { status: 400 });
  }
}
