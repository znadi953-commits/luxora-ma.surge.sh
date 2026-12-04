import { routeWithRustWasm } from "@/hyperstack/rust-wasm-router";

/* /api/hyperstack/router — Routeur Haute-Vitesse WebAssembly / Actix-web (< 1 ms)
 * + banc de débit 1 000 requêtes en temps réel.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  // Warm-up + benchmark réel de 1 000 routages WASM consécutifs
  await routeWithRustWasm("warmup");
  const samples = [
    "Salam chno homa les packs dyalkom ?",
    "Écris un script JavaScript de tri rapide et répare les bugs avec LangGraph",
    "Clique sur le bouton Tarifs avec Playwright vision-to-action",
    "Analyse ce fichier Excel et les formules LaTeX avec RAG-Anything",
  ];
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 1000; i++) {
    await routeWithRustWasm(samples[i % samples.length]);
  }
  const totalMs = Number(process.hrtime.bigint() - t0) / 1_000_000;
  const avgUs = Number(((totalMs * 1000) / 1000).toFixed(2));
  const estRps = Math.round(1_000_000 / Math.max(avgUs, 0.5));

  return Response.json(
    {
      ok: true,
      engine: process.env.RUST_ROUTER_URL ? "actix-rust+wasm" : "wasm-kernel",
      benchmark1000: {
        requests: 1000,
        totalMs: Number(totalMs.toFixed(3)),
        avgMicroseconds: avgUs,
        estimatedThroughputRps: estRps,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  let body: { input?: unknown; hasImage?: unknown };
  try {
    body = (await request.json()) as { input?: unknown; hasImage?: unknown };
  } catch {
    return Response.json({ error: "JSON invalide" }, { status: 400 });
  }
  const input = String(body.input ?? "").trim();
  if (!input) {
    return Response.json({ error: "Champ `input` requis." }, { status: 400 });
  }
  const decision = await routeWithRustWasm(input, { hasImage: Boolean(body.hasImage) });
  return Response.json(decision, { headers: { "Cache-Control": "no-store" } });
}
