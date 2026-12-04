"use client";

import { useState } from "react";
import Link from "next/link";

interface StepTrace {
  cycle: number;
  node: string;
  status: "ok" | "fail" | "healed";
  title: string;
  detail: string;
  ms: number;
}

interface VisionStep {
  step: number;
  action: string;
  targetLabel: string;
  selector: string;
  value?: string;
  coords: { xPct: number; yPct: number };
  confidence: number;
  rationale: string;
}

const DEMO_BUGGY_CODE = `// Exemple volontairement buggé : calcul TTC Maroc (TVA 20%) + remise fidélité
function calculerFactureMAD(montantHT, remisePct) {
  const apresRemise = montantHT - (montantHT * remisePct / 100);
  // BUG : division par zéro / variable mal nommée "tvaMaroc" non définie !
  const totalTTC = apresRemise * (1 + tvaMaroc);
  return Math.round(totalTTC * 100) / 100;
}

const r = calculerFactureMAD(1000, 10);
console.log("Total TTC MAD =", r);
assert(r === 1080, "1000 HT - 10% + 20% TVA doit valoir 1080 MAD");`;

export function HyperStackClient() {
  const [tab, setTab] = useState<"langgraph" | "vision" | "rust" | "vllm">("langgraph");

  // 1) LangGraph Self-Healing state
  const [lgTask, setLgTask] = useState(
    "Calculer une facture TTC au Maroc (TVA 20%) après remise en pourcentage, et vérifier que 1000 MAD HT avec 10% de remise donne exactement 1080 MAD TTC."
  );
  const [lgBroken, setLgBroken] = useState(DEMO_BUGGY_CODE);
  const [lgUseBroken, setLgUseBroken] = useState(true);
  const [lgBusy, setLgBusy] = useState(false);
  const [lgResult, setLgResult] = useState<{
    ok: boolean;
    cyclesUsed: number;
    selfHealed: boolean;
    finalCode: string;
    verification: { passed: boolean; logs: string[]; errors: string[] };
    trace: StepTrace[];
    model: string;
    totalMs: number;
  } | null>(null);

  // 2) Vision-to-Action state
  const [vaGoal, setVaGoal] = useState(
    "Ouvrir la section des tarifs, sélectionner le Pack Starter et cliquer sur le bouton de contact"
  );
  const [vaUrl, setVaUrl] = useState("https://luxora-studio-blush.vercel.app/plans");
  const [vaImage, setVaImage] = useState<string>("");
  const [vaBusy, setVaBusy] = useState(false);
  const [vaResult, setVaResult] = useState<{
    steps: VisionStep[];
    playwrightScript: string;
    pyautoguiScript: string;
    model: string;
    ms: number;
    pageTitle?: string;
  } | null>(null);

  // 3) Rust / WASM Router state
  const [rustInput, setRustInput] = useState(
    "Écris un script Python, teste-le et corrige automatiquement les erreurs avec LangGraph"
  );
  const [rustDecision, setRustDecision] = useState<{
    engine: string;
    hashHex: string;
    laneLabel: string;
    targetBackend: string;
    latencyUs: number;
    latencyMs: number;
  } | null>(null);
  const [bench, setBench] = useState<{
    requests: number;
    totalMs: number;
    avgMicroseconds: number;
    estimatedThroughputRps: number;
  } | null>(null);

  async function runSelfHeal() {
    if (lgBusy || !lgTask.trim()) return;
    setLgBusy(true);
    setLgResult(null);
    try {
      const res = await fetch("/api/hyperstack/langgraph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: lgTask,
          ...(lgUseBroken && lgBroken.trim() ? { brokenCode: lgBroken } : {}),
          language: "javascript",
          maxCycles: 3,
        }),
      });
      const data = await res.json();
      if (res.ok) setLgResult(data);
    } finally {
      setLgBusy(false);
    }
  }

  async function runVision() {
    if (vaBusy || !vaGoal.trim()) return;
    setVaBusy(true);
    setVaResult(null);
    try {
      const res = await fetch("/api/hyperstack/vision-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: vaGoal,
          targetUrl: vaUrl,
          ...(vaImage ? { imageDataUrl: vaImage } : {}),
        }),
      });
      const data = await res.json();
      if (res.ok) setVaResult(data);
    } finally {
      setVaBusy(false);
    }
  }

  async function runRustRoute() {
    const res = await fetch("/api/hyperstack/router", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: rustInput }),
    });
    if (res.ok) setRustDecision(await res.json());
  }

  async function runRustBenchmark() {
    const res = await fetch("/api/hyperstack/router");
    const data = (await res.json()) as { benchmark1000?: typeof bench };
    if (data.benchmark1000) setBench(data.benchmark1000);
  }

  function onScreenshotFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setVaImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <main style={{ maxWidth: 1040, margin: "0 auto", padding: "32px 18px 80px", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <header style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 11.5, fontFamily: "ui-monospace, monospace", color: "#34d399", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
          Architecture HyperStack · Python + Rust + TypeScript 3D
        </div>
        <h1 style={{ margin: "6px 0 8px", fontSize: "clamp(24px, 3.6vw, 36px)" }}>
          L-User → Next.js UI → Rust Router → Python vLLM → LangGraph → Zin Tools → L-Hadaf
        </h1>
        <p style={{ margin: 0, color: "#94a3b8", fontSize: 14.5, maxWidth: 820, lineHeight: 1.6 }}>
          Les 3 piliers actifs dans le studio : <b>Python Brain</b> (connecteur GPU <code>vLLM</code> 10× + cycle auto-correcteur <code>LangGraph</code> + <code>Vision-to-Action</code> Playwright/PyAutoGUI),{" "}
          <b>Rust Vitesse</b> (noyau binaire <code>WebAssembly &lt; 1ms</code> + <code>Actix-web</code> + app bureau <code>Tauri ChatAgent</code>), et{" "}
          <b>Interface Futuriste</b> (<Link href="/mascot" style={{ color: "#38bdf8" }}>Mascotte 3D Three.js vocale</Link> + <Link href="/nexus" style={{ color: "#38bdf8" }}>Graphe interactif Zin Nexus</Link>).
        </p>
      </header>

      {/* Bandeau visuel fidèle au schéma d'architecture */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          padding: "13px 16px",
          borderRadius: 16,
          background: "#0f172a",
          border: "1px solid rgba(255,255,255,.1)",
          marginBottom: 20,
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {[
          { label: "👤 L-User", col: "#38bdf8" },
          { label: "⚡ TypeScript UI (Next.js)", col: "#60a5fa" },
          { label: "🦀 Rust Router (<1ms)", col: "#fb923c" },
          { label: "🐍 Python Brain (vLLM)", col: "#facc15" },
          { label: "🔄 LangGraph (Self-Heal)", col: "#a78bfa" },
          { label: "🧰 Zin Tools (54+)", col: "#34d399" },
          { label: "🚀 L-Hadaf (Output ↺ UI)", col: "#10b981" },
        ].map((step, idx, arr) => (
          <span key={step.label} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span style={{ padding: "5px 10px", borderRadius: 999, background: "#020617", border: `1px solid ${step.col}`, color: step.col }}>
              {step.label}
            </span>
            {idx < arr.length - 1 && <span style={{ color: "#64748b" }}>→</span>}
          </span>
        ))}
      </div>

      {/* Onglets */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
        {[
          { id: "langgraph" as const, label: "🔄 1. LangGraph (Self-Healing Code)" },
          { id: "vision" as const, label: "👁️ 2. Vision-to-Action (Playwright / PyAutoGUI)" },
          { id: "rust" as const, label: "🦀 3. Rust Router (<1ms) & Tauri Desktop" },
          { id: "vllm" as const, label: "🐍 4. Python vLLM Brain + 3D & Nexus" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            style={{
              border: tab === t.id ? "1px solid #10b981" : "1px solid rgba(255,255,255,.14)",
              background: tab === t.id ? "rgba(16,185,129,.18)" : "#0f172a",
              color: tab === t.id ? "#34d399" : "#cbd5e1",
              borderRadius: 999,
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1 : LANGGRAPH SELF-HEALING */}
      {tab === "langgraph" && (
        <section style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,.12)", background: "#0f172a", padding: 20, display: "grid", gap: 14 }}>
          <div>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>
              🔄 Cycle d&apos;Auto-Correction LangGraph (Code → Exécution Sandbox VM → Réparation Automatique)
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: "#94a3b8" }}>
              L&apos;agent écrit ou reçoit du code, l&apos;exécute réellement dans une sandbox isolée <code>node:vm</code> sur le serveur, détecte tout crash ou assertion fausse, et boucle tout seul pour réparer le code avant de livrer.
            </p>
          </div>

          <label style={{ display: "grid", gap: 5, fontSize: 12.5 }}>
            <span style={{ color: "#cbd5e1" }}>Objectif / Spécification :</span>
            <input
              value={lgTask}
              onChange={(e) => setLgTask(e.target.value)}
              style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13.5 }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={lgUseBroken} onChange={(e) => setLgUseBroken(e.target.checked)} />
            <span>Injecter un code buggé au Cycle 1 pour observer la réparation autonome en direct</span>
          </label>

          {lgUseBroken && (
            <textarea
              rows={7}
              value={lgBroken}
              onChange={(e) => setLgBroken(e.target.value)}
              style={{ fontFamily: "ui-monospace, monospace", padding: 12, borderRadius: 12, border: "1px solid #334155", background: "#020617", color: "#fca5a5", fontSize: 12.5 }}
            />
          )}

          <button
            type="button"
            onClick={() => void runSelfHeal()}
            disabled={lgBusy}
            style={{
              justifySelf: "start",
              border: 0,
              borderRadius: 999,
              background: "#a78bfa",
              color: "#1e1b4b",
              fontWeight: 800,
              padding: "10px 22px",
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            {lgBusy ? "🔄 Exécution des cycles LangGraph en cours…" : "▶️ Lancer le Cycle Self-Healing"}
          </button>

          {lgResult && (
            <div style={{ display: "grid", gap: 12, marginTop: 6 }}>
              <div style={{ display: "grid", gap: 8 }}>
                {lgResult.trace.map((st, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: "10px 13px",
                      borderRadius: 12,
                      background: "#020617",
                      border: `1px solid ${
                        st.status === "fail" ? "#ef4444" : st.status === "healed" ? "#a78bfa" : "#10b981"
                      }`,
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                      <span>{st.title}</span>
                      <span style={{ color: "#94a3b8" }}>{st.ms} ms</span>
                    </div>
                    <div style={{ marginTop: 4, color: "#cbd5e1" }}>{st.detail}</div>
                  </div>
                ))}
              </div>

              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#34d399", marginBottom: 6 }}>
                  ✅ Code Final Vérifié ({lgResult.cyclesUsed} cycle(s) · {lgResult.totalMs} ms · modèle {lgResult.model}) :
                </div>
                <pre style={{ margin: 0, padding: 14, borderRadius: 12, background: "#020617", border: "1px solid #1e293b", overflowX: "auto", color: "#e2e8f0", fontSize: 12.5 }}>
                  {lgResult.finalCode}
                </pre>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2 : VISION-TO-ACTION */}
      {tab === "vision" && (
        <section style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,.12)", background: "#0f172a", padding: 20, display: "grid", gap: 14 }}>
          <div>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>
              👁️ Vision-to-Action — Grounding d&apos;Écran & Génération Playwright + PyAutoGUI
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: "#94a3b8" }}>
              Donnez une URL ou une capture d&apos;écran : le modèle de vision repère les coordonnées <code>(x%, y%)</code> et les sélecteurs de chaque bouton/champ, puis produit les scripts <code>Playwright</code> et <code>PyAutoGUI</code> prêts à cliquer à votre place.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
              <span style={{ color: "#cbd5e1" }}>Action demandée à l&apos;agent :</span>
              <input
                value={vaGoal}
                onChange={(e) => setVaGoal(e.target.value)}
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
              <span style={{ color: "#cbd5e1" }}>URL cible (optionnelle) :</span>
              <input
                value={vaUrl}
                onChange={(e) => setVaUrl(e.target.value)}
                placeholder="https://…"
                style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
              />
            </label>
          </div>

          <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
            <span style={{ color: "#cbd5e1" }}>Ou joindre une capture d&apos;écran (PNG / JPG / WEBP) :</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onScreenshotFile(e.target.files?.[0])}
              style={{ fontSize: 12, color: "#94a3b8" }}
            />
          </label>

          <button
            type="button"
            onClick={() => void runVision()}
            disabled={vaBusy}
            style={{
              justifySelf: "start",
              border: 0,
              borderRadius: 999,
              background: "#fb7185",
              color: "#4c0519",
              fontWeight: 800,
              padding: "10px 22px",
              fontSize: 13.5,
              cursor: "pointer",
            }}
          >
            {vaBusy ? "👁️ Analyse visuelle VLM en cours…" : "👁️ Calculer le Plan d'Action & Scripts"}
          </button>

          {vaResult && (
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "grid", gap: 6 }}>
                {vaResult.steps.map((s) => (
                  <div key={s.step} style={{ padding: "9px 12px", borderRadius: 10, background: "#020617", border: "1px solid #1e293b", fontSize: 12.5 }}>
                    <b style={{ color: "#fb7185" }}>
                      Étape {s.step} [{s.action.toUpperCase()}]
                    </b>{" "}
                    — <b>{s.targetLabel}</b> · Sélecteur : <code>{s.selector}</code> · Coordonnées :{" "}
                    <code>({s.coords.xPct}%, {s.coords.yPct}%)</code> · Confiance {Math.round(s.confidence * 100)}%
                    <div style={{ color: "#94a3b8", marginTop: 3 }}>{s.rationale}</div>
                  </div>
                ))}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
                <div>
                  <b style={{ fontSize: 12.5, color: "#38bdf8" }}>🎭 Script Playwright (Web Headless/Headed) :</b>
                  <pre style={{ marginTop: 6, padding: 12, borderRadius: 10, background: "#020617", overflowX: "auto", fontSize: 11.5, color: "#e2e8f0" }}>
                    {vaResult.playwrightScript}
                  </pre>
                </div>
                <div>
                  <b style={{ fontSize: 12.5, color: "#facc15" }}>🖱️ Script PyAutoGUI (Souris/Clavier PC) :</b>
                  <pre style={{ marginTop: 6, padding: 12, borderRadius: 10, background: "#020617", overflowX: "auto", fontSize: 11.5, color: "#e2e8f0" }}>
                    {vaResult.pyautoguiScript}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3 : RUST ROUTER (<1MS) + TAURI DESKTOP */}
      {tab === "rust" && (
        <section style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,.12)", background: "#0f172a", padding: 20, display: "grid", gap: 16 }}>
          <div>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>
              🦀 Vitesse Rust : Routeur Binaire WebAssembly (&lt; 1 ms), Actix-web 4 & App Bureau Tauri v2
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: "#94a3b8" }}>
              Testez en direct le classifieur binaire WebAssembly embarqué (hachage FNV-1a 32-bit + sélection de voie en microsecondes), et téléchargez les projets Rust compilables <b>Tauri Desktop (`ChatAgent`)</b> et <b>Actix-web Router</b>.
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input
              value={rustInput}
              onChange={(e) => setRustInput(e.target.value)}
              style={{ flex: 1, minWidth: 240, padding: "9px 13px", borderRadius: 999, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
            />
            <button
              type="button"
              onClick={() => void runRustRoute()}
              style={{ border: 0, borderRadius: 999, background: "#fb923c", color: "#431407", fontWeight: 800, padding: "9px 18px", cursor: "pointer" }}
            >
              ⚡ Router en &lt; 1 ms
            </button>
            <button
              type="button"
              onClick={() => void runRustBenchmark()}
              style={{ border: "1px solid #fb923c", borderRadius: 999, background: "transparent", color: "#fb923c", fontWeight: 700, padding: "9px 16px", cursor: "pointer" }}
            >
              🏎️ Benchmark 1 000 reqs
            </button>
          </div>

          {rustDecision && (
            <div style={{ padding: 14, borderRadius: 12, background: "#020617", border: "1px solid #fb923c", fontSize: 13, display: "grid", gap: 4 }}>
              <div>
                Latence mesurée : <b style={{ color: "#fb923c" }}>{rustDecision.latencyUs} µs ({rustDecision.latencyMs} ms)</b> · Moteur :{" "}
                <code>{rustDecision.engine}</code> · Hash FNV-1a : <code>0x{rustDecision.hashHex}</code>
              </div>
              <div>
                Voie sélectionnée : <b style={{ color: "#34d399" }}>{rustDecision.laneLabel}</b> → {rustDecision.targetBackend}
              </div>
            </div>
          )}

          {bench && (
            <div style={{ padding: 14, borderRadius: 12, background: "rgba(251,146,60,.1)", border: "1px solid rgba(251,146,60,.4)", fontSize: 13 }}>
              🏎️ <b>1 000 routages exécutés en {bench.totalMs} ms</b> — moyenne <b>{bench.avgMicroseconds} µs / requête</b> (~
              <b>{bench.estimatedThroughputRps.toLocaleString("fr-FR")} req/s</b> sur un seul cœur !).
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
            <a
              href="/api/hyperstack/kits?kit=tauri"
              style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 5 }}
            >
              <b style={{ color: "#fb923c" }}>💻 ChatAgent Desktop (Tauri v2 Rust)</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Application PC Windows / macOS / Linux ultra-légère (~3.8 Mo vs 180 Mo Electron) + télémétrie CPU/RAM Rust.</span>
              <span style={{ fontSize: 12.5, color: "#34d399", fontWeight: 700 }}>⬇ Télécharger ChatAgent-Tauri-Rust.zip</span>
            </a>

            <a
              href="/api/hyperstack/kits?kit=actix-router"
              style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 5 }}
            >
              <b style={{ color: "#fb923c" }}>🦀 Zin High-Speed Router (Actix-web 4)</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Serveur Rust Actix-web + DashMap lock-free (&lt; 1 ms, 1M+ connexions) prêt à brancher via <code>RUST_ROUTER_URL</code>.</span>
              <span style={{ fontSize: 12.5, color: "#34d399", fontWeight: 700 }}>⬇ Télécharger Zin-Actix-Rust-Router.zip</span>
            </a>

            <a
              href="/api/hyperstack/kits?kit=python-brain"
              style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 5 }}
            >
              <b style={{ color: "#facc15" }}>🐍 Python Brain (vLLM + LangGraph)</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Serveur FastAPI + vLLM GPU (Llama 3.3 / Qwen 2.5) + StateGraph Python + Playwright.</span>
              <span style={{ fontSize: 12.5, color: "#34d399", fontWeight: 700 }}>⬇ Télécharger Zin-Python-vLLM-LangGraph-Brain.zip</span>
            </a>
          </div>
        </section>
      )}

      {/* TAB 4 : PYTHON VLLM + 3D MASCOT + NEXUS */}
      {tab === "vllm" && (
        <section style={{ borderRadius: 18, border: "1px solid rgba(255,255,255,.12)", background: "#0f172a", padding: 20, display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            🐍 Connecteur vLLM High-Throughput + Interfaces 3D & Graphe
          </h2>
          <p style={{ margin: 0, fontSize: 13.5, color: "#cbd5e1", lineHeight: 1.6 }}>
            Le fournisseur natif <b><code>vllm</code> (Python GPU Brain)</b> est désormais intégré en <b>priorité #1</b> dans le routeur d&apos;IA du site (<code>src/router/providers.ts</code>) : dès que vous renseignez votre URL GPU (<code>VLLM_BASE_URL</code> ou dans la carte vLLM sur <Link href="/router" style={{ color: "#38bdf8" }}>/router</Link>), toutes les réponses de <code>ChatAgent</code> passent en priorité sur vos modèles <b>Llama 3.3 / Qwen 2.5 / DeepSeek-R1</b> avec PagedAttention (jusqu&apos;à 10× plus rapide), et basculent automatiquement sans coupure sur le cloud si le GPU est éteint.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
            <Link href="/router" style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}>
              <b style={{ color: "#facc15" }}>⚙️ Configurer vLLM GPU dans /router</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Collez l&apos;adresse de votre serveur vLLM (<code>http://gpu:8000/v1</code>) et testez la latence en 1 clic.</span>
            </Link>

            <Link href="/mascot" style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}>
              <b style={{ color: "#f472b6" }}>🦊 Ouvrir Zin Mascot 3D (/mascot)</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Maillage Three.js WebGL superellipsoïde réactif au micro et aux mouvements de souris en direct.</span>
            </Link>

            <Link href="/nexus" style={{ padding: 15, borderRadius: 14, background: "#020617", border: "1px solid #334155", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}>
              <b style={{ color: "#22d3ee" }}>🕸️ Ouvrir Zin Nexus Graph (/nexus)</b>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>Carte physique interactive où les projets et les étages d&apos;agents s&apos;animent sous vos yeux.</span>
            </Link>
          </div>
        </section>
      )}
    </main>
  );
}
