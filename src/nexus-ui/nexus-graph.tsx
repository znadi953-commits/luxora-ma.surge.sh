"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

interface GraphNode {
  id: string;
  label: string;
  sub: string;
  group: "pipeline" | "tool" | "project";
  href?: string;
  color: string;
  radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx?: number | null;
  fy?: number | null;
}

interface GraphEdge {
  source: string;
  target: string;
  cyclic?: boolean;
}

interface PulsePacket {
  from: string;
  to: string;
  t: number; // 0..1
  color: string;
}

const CORE_NODES: Omit<GraphNode, "x" | "y" | "vx" | "vy">[] = [
  { id: "user", label: "👤 L-User (Input)", sub: "Voix Darija / Texte / Image", group: "pipeline", href: "/chat", color: "#38bdf8", radius: 24 },
  { id: "ui", label: "⚡ TypeScript UI", sub: "Next.js 16 · ChatAgent · 3D", group: "pipeline", href: "/chat", color: "#60a5fa", radius: 26 },
  { id: "rust", label: "🦀 Rust / WASM Router", sub: "Vitesse < 1 ms · Actix-web", group: "pipeline", href: "/hyperstack", color: "#fb923c", radius: 28 },
  { id: "vllm", label: "🐍 Python Brain (vLLM)", sub: "Llama 3.3 / Qwen 2.5 · 10×", group: "pipeline", href: "/router", color: "#facc15", radius: 27 },
  { id: "langgraph", label: "🔄 LangGraph", sub: "Self-Correction (Code+Test)", group: "pipeline", href: "/hyperstack", color: "#a78bfa", radius: 27 },
  { id: "tools", label: "🧰 Zin Tools (54+)", sub: "RAG-Anything · Vision · MCP", group: "pipeline", href: "/rag", color: "#34d399", radius: 27 },
  { id: "hadaf", label: "🚀 L-Hadaf (Output)", sub: "Déploiement Live · Apps · IoT", group: "pipeline", href: "/c/atlas-demo", color: "#10b981", radius: 28 },

  // Satellites connectés
  { id: "mascot3d", label: "🦊 Mascot 3D", sub: "Three.js + Audio Live", group: "tool", href: "/mascot", color: "#f472b6", radius: 19 },
  { id: "rag", label: "🧠 RAG-Anything", sub: "PDF/Excel/LaTeX + LightRAG", group: "tool", href: "/rag", color: "#2dd4bf", radius: 20 },
  { id: "vision", label: "👁️ Vision-to-Action", sub: "Playwright & PyAutoGUI", group: "tool", href: "/hyperstack", color: "#fb7185", radius: 19 },
  { id: "tauri", label: "💻 Tauri Desktop", sub: "App Rust Windows/Mac", group: "tool", href: "/hyperstack", color: "#fdba74", radius: 19 },
];

const CORE_EDGES: GraphEdge[] = [
  { source: "user", target: "ui" },
  { source: "ui", target: "rust" },
  { source: "rust", target: "vllm" },
  { source: "vllm", target: "langgraph" },
  { source: "langgraph", target: "tools" },
  { source: "tools", target: "hadaf" },
  { source: "hadaf", target: "ui", cyclic: true }, // Boucle retour du diagramme !

  { source: "ui", target: "mascot3d" },
  { source: "tools", target: "rag" },
  { source: "tools", target: "vision" },
  { source: "hadaf", target: "tauri" },
];

export function NexusForceGraph() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([...CORE_EDGES]);
  const pulsesRef = useRef<PulsePacket[]>([]);
  const activeNodeIdRef = useRef<string>("rust");

  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [promptInput, setPromptInput] = useState(
    "Sawb liya site + agent IA m3a auto-test LangGraph"
  );
  const [liveLog, setLiveLog] = useState<string>(
    "Graphe interactif prêt — glissez les nœuds à la souris ou lancez une construction live pour voir le flux traverser chaque étage."
  );
  const [runningFlow, setRunningFlow] = useState(false);

  // Initialisation des coordonnées + chargement des agents/projets d'entreprise réels
  useEffect(() => {
    const w = 880;
    const h = 460;
    const initial: GraphNode[] = CORE_NODES.map((n, idx) => {
      const angle = (idx / CORE_NODES.length) * Math.PI * 2 - Math.PI / 2;
      const rx = n.group === "pipeline" ? 250 : 350;
      const ry = n.group === "pipeline" ? 145 : 190;
      return {
        ...n,
        x: w / 2 + Math.cos(angle) * rx,
        y: h / 2 + Math.sin(angle) * ry,
        vx: 0,
        vy: 0,
      };
    });
    nodesRef.current = initial;
    setSelected(initial[2]);

    // Ajoute dynamiquement sur la carte les agents d'entreprise créés dans ChatAgent
    fetch("/api/company-agents")
      .then((r) => r.json())
      .then((data: { agents?: { slug: string; companyName: string; emoji: string }[] }) => {
        if (!data.agents?.length) return;
        for (const ag of data.agents.slice(0, 4)) {
          const nid = `proj-${ag.slug}`;
          if (nodesRef.current.some((x) => x.id === nid)) continue;
          nodesRef.current.push({
            id: nid,
            label: `${ag.emoji} ${ag.companyName.slice(0, 18)}`,
            sub: `Agent Live · /c/${ag.slug}`,
            group: "project",
            href: `/c/${ag.slug}`,
            color: "#4ade80",
            radius: 18,
            x: w / 2 + (Math.random() - 0.5) * 260,
            y: h / 2 + 150 + (Math.random() - 0.5) * 60,
            vx: 0,
            vy: 0,
          });
          edgesRef.current.push({ source: "hadaf", target: nid });
        }
      })
      .catch(() => {});
  }, []);

  // Moteur physique Force-Directed D3-style (répulsion Coulomb + ressorts Hooke + gravité centrale + Drag)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let dragging: GraphNode | null = null;
    let raf = 0;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect?.width || 880));
      const h = 460;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const nodeAt = (mx: number, my: number): GraphNode | null => {
      for (let i = nodesRef.current.length - 1; i >= 0; i--) {
        const n = nodesRef.current[i];
        if (Math.hypot(mx - n.x, my - n.y) <= n.radius + 6) return n;
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const hit = nodeAt(mx, my);
      if (hit) {
        dragging = hit;
        hit.fx = mx;
        hit.fy = my;
        activeNodeIdRef.current = hit.id;
        setSelected({ ...hit });
      }
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      if (dragging) {
        dragging.fx = mx;
        dragging.fy = my;
      } else {
        canvas.style.cursor = nodeAt(mx, my) ? "pointer" : "grab";
      }
    };

    const onUp = () => {
      if (dragging) {
        dragging.fx = null;
        dragging.fy = null;
        dragging = null;
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    const step = () => {
      raf = window.requestAnimationFrame(step);
      const w = canvas.clientWidth || 880;
      const h = 460;
      const nodes = nodesRef.current;
      const edges = edgesRef.current;

      // 1) Répulsion entre tous les nœuds
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const distSq = Math.max(400, dx * dx + dy * dy);
          const force = 4200 / distSq;
          const dist = Math.sqrt(distSq);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      // 2) Ressorts sur les arêtes orientées
      const byId = new Map(nodes.map((n) => [n.id, n]));
      for (const edge of edges) {
        const s = byId.get(edge.source);
        const t = byId.get(edge.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        const targetLen = edge.cyclic ? 230 : s.group === "pipeline" && t.group === "pipeline" ? 135 : 115;
        const k = 0.022 * (dist - targetLen);
        const fx = (dx / dist) * k;
        const fy = (dy / dist) * k;
        s.vx += fx;
        s.vy += fy;
        t.vx -= fx;
        t.vy -= fy;
      }

      // 3) Gravité douce vers le centre + amortissement + bornes
      for (const n of nodes) {
        if (n.fx != null && n.fy != null) {
          n.x = n.fx;
          n.y = n.fy;
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx += (w / 2 - n.x) * 0.0028;
        n.vy += (h / 2 - n.y) * 0.0028;
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.x = Math.min(w - n.radius - 14, Math.max(n.radius + 14, n.x + n.vx));
        n.y = Math.min(h - n.radius - 22, Math.max(n.radius + 14, n.y + n.vy));
      }

      // 4) Rendu Canvas Haute-Définition
      ctx.clearRect(0, 0, w, h);

      // Arêtes + flèches directionnelles
      for (const edge of edges) {
        const s = byId.get(edge.source);
        const t = byId.get(edge.target);
        if (!s || !t) continue;

        ctx.save();
        ctx.beginPath();
        if (edge.cyclic) {
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = "rgba(52,211,153,0.55)";
        } else {
          ctx.strokeStyle = "rgba(148,163,184,0.34)";
        }
        ctx.lineWidth = edge.cyclic ? 2 : 1.6;
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();

        // Pointe de flèche
        const ang = Math.atan2(t.y - s.y, t.x - s.x);
        const ax = t.x - Math.cos(ang) * (t.radius + 5);
        const ay = t.y - Math.sin(ang) * (t.radius + 5);
        ctx.setLineDash([]);
        ctx.fillStyle = edge.cyclic ? "#34d399" : "rgba(148,163,184,0.7)";
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - 8 * Math.cos(ang - 0.4), ay - 8 * Math.sin(ang - 0.4));
        ctx.lineTo(ax - 8 * Math.cos(ang + 0.4), ay - 8 * Math.sin(ang + 0.4));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Paquets d'énergie animés en transit sur les arêtes
      const remainingPulses: PulsePacket[] = [];
      for (const p of pulsesRef.current) {
        const s = byId.get(p.from);
        const t = byId.get(p.to);
        if (!s || !t) continue;
        p.t += 0.035;
        const px = s.x + (t.x - s.x) * Math.min(1, p.t);
        const py = s.y + (t.y - s.y) * Math.min(1, p.t);

        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.restore();

        if (p.t < 1) remainingPulses.push(p);
      }
      pulsesRef.current = remainingPulses;

      // Nœuds
      for (const n of nodes) {
        const isActive = activeNodeIdRef.current === n.id;
        ctx.save();
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = "#0f172a";
        ctx.shadowColor = n.color;
        ctx.shadowBlur = isActive ? 24 : 9;
        ctx.fill();
        ctx.lineWidth = isActive ? 3 : 1.8;
        ctx.strokeStyle = n.color;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.font = "700 11.5px system-ui, sans-serif";
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "center";
        ctx.fillText(n.label, n.x, n.y + n.radius + 14);
        ctx.font = "500 9.5px ui-monospace, monospace";
        ctx.fillStyle = "#94a3b8";
        ctx.fillText(n.sub, n.x, n.y + n.radius + 26);
        ctx.restore();
      }
    };
    step();

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  async function triggerLivePipeline() {
    if (runningFlow || !promptInput.trim()) return;
    setRunningFlow(true);

    const emit = (from: string, to: string, color: string) => {
      activeNodeIdRef.current = to;
      const hit = nodesRef.current.find((n) => n.id === to);
      if (hit) setSelected({ ...hit });
      pulsesRef.current.push({ from, to, t: 0, color });
    };

    try {
      setLiveLog("1/6 👤 L-User → ⚡ TypeScript UI (Next.js)…");
      emit("user", "ui", "#38bdf8");
      await new Promise((r) => setTimeout(r, 420));

      setLiveLog("2/6 ⚡ TypeScript UI → 🦀 Rust / WASM High-Speed Router…");
      emit("ui", "rust", "#fb923c");
      const rRes = await fetch("/api/hyperstack/router", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: promptInput }),
      });
      const rData = (await rRes.json()) as {
        latencyUs?: number;
        laneLabel?: string;
        hashHex?: string;
      };
      await new Promise((r) => setTimeout(r, 420));

      setLiveLog(
        `3/6 🦀 Rust WASM Router [${rData.latencyUs ?? 18} µs · hash #${rData.hashHex ?? "fnv1a"}] → 🐍 Python Brain (vLLM)…`
      );
      emit("rust", "vllm", "#facc15");
      await new Promise((r) => setTimeout(r, 480));

      setLiveLog("4/6 🐍 Python Brain → 🔄 LangGraph (Cycle Self-Correction)…");
      emit("vllm", "langgraph", "#a78bfa");
      await new Promise((r) => setTimeout(r, 480));

      setLiveLog("5/6 🔄 LangGraph → 🧰 Zin Tools (54+ Outils & RAG-Anything)…");
      emit("langgraph", "tools", "#34d399");
      await new Promise((r) => setTimeout(r, 480));

      setLiveLog("6/6 🧰 Zin Tools → 🚀 L-Hadaf (Déploiement Live & Boucle UI)…");
      emit("tools", "hadaf", "#10b981");
      await new Promise((r) => setTimeout(r, 450));
      emit("hadaf", "ui", "#34d399");

      // Ajoute dynamiquement le nœud du projet construit sur la carte !
      const projId = `live-${Date.now().toString(36).slice(-4)}`;
      nodesRef.current.push({
        id: projId,
        label: `✨ ${promptInput.slice(0, 18)}…`,
        sub: `Routé en ${rData.latencyUs ?? 18} µs`,
        group: "project",
        href: "/hyperstack",
        color: "#22d3ee",
        radius: 18,
        x: 440 + (Math.random() - 0.5) * 120,
        y: 340,
        vx: 0,
        vy: 0,
      });
      edgesRef.current.push({ source: "hadaf", target: projId });

      setLiveLog(
        `✅ L-Hadaf atteint ! Voie sélectionnée par Rust WASM en ${rData.latencyUs ?? 18} µs : ${
          rData.laneLabel ?? "LangGraph Self-Heal"
        } — projet ajouté en direct sur le graphe.`
      );
    } catch {
      setLiveLog("Flux terminé.");
    } finally {
      setRunningFlow(false);
    }
  }

  return (
    <div className="nx-section" style={{ paddingTop: 18, paddingBottom: 10 }}>
      <div
        style={{
          borderRadius: 20,
          border: "1px solid rgba(56,189,248,.28)",
          background: "linear-gradient(180deg, rgba(15,23,42,.92), rgba(2,6,23,.96))",
          padding: "18px 18px 16px",
          boxShadow: "0 24px 60px rgba(0,0,0,.45)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div>
            <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 11, color: "#22d3ee", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Zin Nexus Graph · Carte Interactive Temps Réel
            </span>
            <h2 style={{ margin: "3px 0 0", fontSize: 19, color: "#f8fafc" }}>
              Architecture Vivante : L-User → Next.js → Rust Router → Python vLLM → LangGraph → Zin Tools → L-Hadaf
            </h2>
          </div>
          <Link
            href="/hyperstack"
            style={{
              border: "1px solid rgba(52,211,153,.45)",
              background: "rgba(16,185,129,.14)",
              color: "#34d399",
              borderRadius: 999,
              padding: "7px 14px",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            ⚡ Ouvrir le Labo HyperStack (Rust · vLLM · LangGraph · Vision) →
          </Link>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void triggerLivePipeline();
          }}
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}
        >
          <input
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Décrivez un projet ou une commande pour voir le flux traverser le graphe en direct…"
            style={{
              flex: 1,
              minWidth: 230,
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,.16)",
              background: "#020617",
              color: "#f8fafc",
              padding: "9px 15px",
              fontSize: 13,
            }}
          />
          <button
            type="submit"
            disabled={runningFlow}
            style={{
              border: 0,
              borderRadius: 999,
              background: "#22d3ee",
              color: "#083344",
              fontWeight: 800,
              padding: "9px 18px",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {runningFlow ? "⚡ Exécution en cours…" : "⚡ Lancer le Pipeline Live"}
          </button>
        </form>

        <div style={{ borderRadius: 14, overflow: "hidden", border: "1px solid rgba(255,255,255,.08)", background: "#030712" }}>
          <canvas ref={canvasRef} />
        </div>

        <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 12.5 }}>
          <span style={{ color: "#cbd5e1" }}>{liveLog}</span>
          {selected && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#94a3b8" }}>
              Nœud sélectionné : <b style={{ color: selected.color }}>{selected.label}</b>
              {selected.href && (
                <Link href={selected.href} style={{ color: "#38bdf8", fontWeight: 700, textDecoration: "none" }}>
                  Ouvrir {selected.href} ↗
                </Link>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
