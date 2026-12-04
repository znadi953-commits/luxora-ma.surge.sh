"use client";

import { useEffect, useState } from "react";

import { ChatMic } from "@/voice-ui/chat-mic";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AgentSummary {
  id: string;
  slug: string;
  companyName: string;
  agentName: string;
  emoji: string;
  sector: string;
  docsCount: number;
  sources: string[];
}

type HubTab = "build" | "train" | "connect" | "install";

export function ChatAgentHub({
  variant = "floating",
  onSendChatPrompt,
}: {
  variant?: "tool" | "floating";
  onSendChatPrompt?: (prompt: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<HubTab>("build");
  const [watchMode, setWatchMode] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedMsg, setInstalledMsg] = useState("");

  // Liste d'agents entreprise
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("atlas-demo");

  // Formulaire Création d'Agent
  const [companyName, setCompanyName] = useState("");
  const [agentName, setAgentName] = useState("");
  const [emoji, setEmoji] = useState("🤖");
  const [sector, setSector] = useState("E-commerce, Santé, Immobilier, Auto…");
  const [sopRules, setSopRules] = useState(
    "Répondre uniquement depuis les documents de l'entreprise. Aucun prix inventé ; escalade immédiate vers un humain si hors barème."
  );
  const [companyUrl, setCompanyUrl] = useState("");
  const [companyData, setCompanyData] = useState("");
  const [buildFiles, setBuildFiles] = useState<File[]>([]);
  const [building, setBuilding] = useState(false);
  const [buildResult, setBuildResult] = useState<{
    slug: string;
    apiKey: string;
    portal: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Formulaire Entraînement Data Entreprise
  const [trainData, setTrainData] = useState("");
  const [trainUrl, setTrainUrl] = useState("");
  const [trainFiles, setTrainFiles] = useState<File[]>([]);
  const [training, setTraining] = useState(false);
  const [trainFeedback, setTrainFeedback] = useState("");

  // Test en direct dans le Hub ou sur Smartwatch
  const [testQuestion, setTestQuestion] = useState("");
  const [testAnswer, setTestAnswer] = useState("");
  const [testing, setTesting] = useState(false);

  // Capture de l'événement natif d'installation PWA + détection Smartwatch (`?watch=1` ou écran <= 270px)
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const params = new URLSearchParams(window.location.search);
    if (params.get("watch") === "1" || window.innerWidth <= 270) {
      setWatchMode(true);
    }
    if (params.get("hub") === "1") {
      setOpen(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  async function refreshAgents() {
    try {
      const res = await fetch("/api/company-agents");
      const data = (await res.json()) as { agents?: AgentSummary[] };
      if (data.agents?.length) {
        setAgents(data.agents);
        if (!data.agents.some((a) => a.slug === selectedSlug)) {
          setSelectedSlug(data.agents[0].slug);
        }
      }
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (open || watchMode) void refreshAgents();
  }, [open, watchMode]);

  async function handleCreateAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!companyName.trim() || building) return;
    setBuilding(true);
    setErrorMsg("");
    setBuildResult(null);

    try {
      const form = new FormData();
      form.append("companyName", companyName.trim());
      form.append("agentName", agentName.trim());
      form.append("emoji", emoji.trim() || "🤖");
      form.append("sector", sector.trim());
      form.append("sopRules", sopRules.trim());
      if (companyUrl.trim()) form.append("companyUrl", companyUrl.trim());
      if (companyData.trim()) form.append("companyData", companyData.trim());
      for (const f of buildFiles) form.append("files", f);

      const res = await fetch("/api/company-agents", { method: "POST", body: form });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        agent?: AgentSummary;
        apiKey?: string;
        links?: { portal: string };
      };
      if (!res.ok || !data.agent) {
        setErrorMsg(data.error ?? "Impossible de créer l'agent.");
        return;
      }
      setBuildResult({
        slug: data.agent.slug,
        apiKey: data.apiKey ?? "",
        portal: data.links?.portal ?? `/c/${data.agent.slug}`,
      });
      setSelectedSlug(data.agent.slug);
      setBuildFiles([]);
      await refreshAgents();
    } catch {
      setErrorMsg("Erreur réseau lors de la création.");
    } finally {
      setBuilding(false);
    }
  }

  async function handleTrainAgent(e: React.FormEvent) {
    e.preventDefault();
    if (training) return;
    setTraining(true);
    setTrainFeedback("");
    setErrorMsg("");
    try {
      const form = new FormData();
      if (trainData.trim()) form.append("companyData", trainData.trim());
      if (trainUrl.trim()) form.append("companyUrl", trainUrl.trim());
      for (const f of trainFiles) form.append("files", f);

      const res = await fetch(`/api/company-agents/${selectedSlug}/train`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        added?: number;
        totalDocs?: number;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Échec de l'entraînement.");
        return;
      }
      setTrainFeedback(
        `✅ +${data.added ?? 1} source(s) indexée(s) dans RAG-Anything (${data.totalDocs ?? 1} au total pour ${selectedSlug}).`
      );
      setTrainData("");
      setTrainUrl("");
      setTrainFiles([]);
      await refreshAgents();
    } catch {
      setErrorMsg("Erreur réseau pendant l'indexation.");
    } finally {
      setTraining(false);
    }
  }

  async function askSelectedAgent(questionOverride?: string, device: "web" | "watch" = "web") {
    const q = (questionOverride ?? testQuestion).trim();
    if (!q || testing) return;
    setTesting(true);
    setTestAnswer("…");
    try {
      const res = await fetch(`/api/company-agents/${selectedSlug}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, device }),
      });
      const data = (await res.json()) as { answer?: string; citations?: string[]; error?: string };
      const cite = data.citations?.length ? `\n📚 [${data.citations.join(", ")}]` : "";
      setTestAnswer((data.answer || data.error || "Aucune réponse.") + cite);
    } catch {
      setTestAnswer("Connexion interrompue.");
    } finally {
      setTesting(false);
    }
  }

  async function triggerNativeInstall() {
    if (!deferredPrompt) {
      setInstalledMsg(
        "Astuce : dans Chrome/Edge/Brave cliquez sur l'icône « Installer ChatAgent » dans la barre d'adresse, ou téléchargez le lanceur Windows/Mac/Linux ci-dessous."
      );
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalledMsg("✅ ChatAgent est installé sur votre appareil !");
      setDeferredPrompt(null);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://luxora-studio-blush.vercel.app";
  const currentAgent = agents.find((a) => a.slug === selectedSlug);

  // ⌚ Interface Smartwatch plein écran (Apple Watch / Wear OS / écrans compacts)
  if (watchMode) {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9999,
          background: "#000",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 10,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{
            width: 242,
            minHeight: 284,
            borderRadius: 50,
            border: "2px solid #1e293b",
            background: "radial-gradient(circle at top, #0f172a, #000)",
            padding: "16px 14px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            textAlign: "center",
            boxShadow: "0 0 42px rgba(16,185,129,.22)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 10.5 }}>
            <b style={{ color: "#34d399" }}>⌚ ChatAgent</b>
            <button
              type="button"
              onClick={() => setWatchMode(false)}
              style={{
                border: 0,
                borderRadius: 999,
                background: "#1e293b",
                color: "#cbd5e1",
                padding: "3px 8px",
                fontSize: 10,
                cursor: "pointer",
              }}
            >
              Quitter
            </button>
          </div>

          <select
            aria-label="Choisir l'agent sur la montre"
            value={selectedSlug}
            onChange={(e) => setSelectedSlug(e.target.value)}
            style={{
              marginTop: 6,
              background: "#0f172a",
              color: "#e2e8f0",
              border: "1px solid #334155",
              borderRadius: 999,
              padding: "4px 8px",
              fontSize: 11,
            }}
          >
            {agents.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.emoji} {a.companyName}
              </option>
            ))}
          </select>

          <div
            style={{
              fontSize: 12,
              lineHeight: 1.4,
              margin: "8px 0",
              maxHeight: 108,
              overflowY: "auto",
              color: "#f8fafc",
            }}
          >
            {testAnswer || "Parlez ou tapez pour interroger votre agent depuis votre montre."}
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <ChatMic
              guest
              disabled={testing}
              onText={(spoken) => void askSelectedAgent(spoken, "watch")}
              onSend={(spoken) => void askSelectedAgent(spoken, "watch")}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askSelectedAgent(testQuestion, "watch");
                setTestQuestion("");
              }}
              style={{ display: "flex", gap: 4, width: "100%" }}
            >
              <input
                value={testQuestion}
                onChange={(e) => setTestQuestion(e.target.value)}
                placeholder="Question courte…"
                style={{
                  flex: 1,
                  minWidth: 0,
                  borderRadius: 999,
                  border: "1px solid #334155",
                  background: "#0f172a",
                  color: "#fff",
                  padding: "4px 9px",
                  fontSize: 11,
                }}
              />
              <button
                type="submit"
                style={{
                  border: 0,
                  borderRadius: 999,
                  background: "#10b981",
                  color: "#052e16",
                  fontWeight: 800,
                  padding: "4px 9px",
                  fontSize: 11,
                }}
              >
                ↑
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {variant === "tool" ? (
        <button
          type="button"
          className="rt-tool"
          onClick={() => setOpen(true)}
          title="ChatAgent : Créer un agent, entraîner sur les données d'une entreprise, connecter plateformes/IoT & installer l'app (PC, Mac, Android, iOS, Watch)"
        >
          🏭<span className="rt-tool-label">ChatAgent</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{
            position: "fixed",
            left: 16,
            bottom: 16,
            zIndex: 80,
            border: "1px solid rgba(16,185,129,.45)",
            borderRadius: 999,
            background: "#0f172a",
            color: "#34d399",
            padding: "9px 15px",
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
            boxShadow: "0 10px 28px rgba(0,0,0,.22)",
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
          }}
        >
          🏭 ChatAgent · Agents, Data & App
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ChatAgent — Usine d'Agents, Données Entreprise & App Multi-Appareils"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9500,
            background: "rgba(2,6,23,.72)",
            backdropFilter: "blur(5px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 14,
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            style={{
              width: "min(840px, 100%)",
              maxHeight: "90dvh",
              overflowY: "auto",
              background: "#0f172a",
              color: "#f8fafc",
              border: "1px solid rgba(255,255,255,.14)",
              borderRadius: 20,
              padding: "18px 20px 22px",
              boxShadow: "0 28px 80px rgba(0,0,0,.55)",
            }}
          >
            {/* En-tête */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <div>
                <div style={{ fontSize: 11, color: "#34d399", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  ChatAgent · Tout-en-un
                </div>
                <h2 style={{ margin: "2px 0 0", fontSize: 19 }}>
                  Créez des Agents, Entraînez sur la Data de chaque Entreprise & Connectez Tout
                </h2>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setWatchMode(true);
                  }}
                  style={{
                    border: "1px solid rgba(255,255,255,.16)",
                    background: "#1e293b",
                    color: "#e2e8f0",
                    borderRadius: 999,
                    padding: "6px 11px",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  ⌚ Mode Watch
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  style={{
                    border: 0,
                    background: "#1e293b",
                    color: "#cbd5e1",
                    borderRadius: 999,
                    width: 32,
                    height: 32,
                    cursor: "pointer",
                    fontSize: 15,
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Onglets */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 14, borderBottom: "1px solid rgba(255,255,255,.1)", paddingBottom: 12 }}>
              {[
                { id: "build" as const, label: "🏭 1. Créer un Agent" },
                { id: "train" as const, label: "📚 2. Entraîner Data Entreprise" },
                { id: "connect" as const, label: "🔌 3. Plateformes & Appareils" },
                { id: "install" as const, label: "📲 4. Installer l'App ChatAgent" },
              ].map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => {
                    setTab(tItem.id);
                    setErrorMsg("");
                  }}
                  style={{
                    border: tab === tItem.id ? "1px solid #10b981" : "1px solid rgba(255,255,255,.12)",
                    background: tab === tItem.id ? "rgba(16,185,129,.18)" : "#1e293b",
                    color: tab === tItem.id ? "#34d399" : "#cbd5e1",
                    borderRadius: 999,
                    padding: "7px 13px",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {tItem.label}
                </button>
              ))}
            </div>

            {errorMsg && (
              <div style={{ marginTop: 12, padding: "9px 12px", borderRadius: 10, background: "rgba(239,68,68,.16)", border: "1px solid rgba(239,68,68,.4)", color: "#fca5a5", fontSize: 12.5 }}>
                ⚠ {errorMsg}
              </div>
            )}

            {/* TAB 1 : CRÉER UN AGENT */}
            {tab === "build" && (
              <form onSubmit={handleCreateAgent} style={{ marginTop: 14, display: "grid", gap: 11 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                  <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                    <span style={{ color: "#94a3b8" }}>Nom de l&apos;entreprise *</span>
                    <input
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Ex : Clinique Anfa, MarocSolar, Café Atlas…"
                      style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                    />
                  </label>
                  <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                    <span style={{ color: "#94a3b8" }}>Nom de l&apos;Agent + Emoji</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        value={emoji}
                        onChange={(e) => setEmoji(e.target.value)}
                        style={{ width: 48, textAlign: "center", padding: "8px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff" }}
                      />
                      <input
                        value={agentName}
                        onChange={(e) => setAgentName(e.target.value)}
                        placeholder="Ex : Yasmine · Conseillère Client"
                        style={{ flex: 1, padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                      />
                    </div>
                  </label>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                  <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                    <span style={{ color: "#94a3b8" }}>Secteur / Métier</span>
                    <input
                      value={sector}
                      onChange={(e) => setSector(e.target.value)}
                      style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                    />
                  </label>
                  <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                    <span style={{ color: "#94a3b8" }}>Site web de l&apos;entreprise à aspirer (optionnel)</span>
                    <input
                      value={companyUrl}
                      onChange={(e) => setCompanyUrl(e.target.value)}
                      placeholder="https://mon-entreprise.ma"
                      style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                    />
                  </label>
                </div>

                <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                  <span style={{ color: "#94a3b8" }}>
                    Données propres de l&apos;entreprise (Catalogue, Tarifs MAD, Horaires, FAQ, Procédures) :
                  </span>
                  <textarea
                    rows={4}
                    value={companyData}
                    onChange={(e) => setCompanyData(e.target.value)}
                    placeholder="Collez ici les prix, produits, horaires, règles de livraison ou conditions de l'entreprise…"
                    style={{ padding: "9px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                  />
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                  <span style={{ color: "#94a3b8" }}>
                    Fichiers de l&apos;entreprise (PDF, Excel .xlsx/.csv, Word .docx, PowerPoint .pptx, Images) :
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.xlsx,.xls,.csv,.docx,.pptx,.txt,.md,.json,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setBuildFiles(e.target.files ? [...e.target.files] : [])}
                    style={{ fontSize: 12, color: "#cbd5e1" }}
                  />
                </label>

                <label style={{ display: "grid", gap: 4, fontSize: 12 }}>
                  <span style={{ color: "#94a3b8" }}>Garde-fous SOP (Zéro hallucination + Escalade humaine) :</span>
                  <input
                    value={sopRules}
                    onChange={(e) => setSopRules(e.target.value)}
                    style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 12.5 }}
                  />
                </label>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                  <button
                    type="submit"
                    disabled={building || !companyName.trim()}
                    style={{
                      border: 0,
                      borderRadius: 999,
                      background: "#10b981",
                      color: "#052e16",
                      fontWeight: 800,
                      padding: "10px 20px",
                      fontSize: 13.5,
                      cursor: "pointer",
                    }}
                  >
                    {building ? "Création & Entraînement RAG-Anything…" : "🚀 Créer & Activer l'Agent"}
                  </button>

                  {onSendChatPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        onSendChatPrompt(
                          "Sawb liya agent IA l charika smitha MarocSolar (panneaux solaires f Casa) : Pack Maison 3kW b 24 900 MAD, Pack Villa 6kW b 42 000 MAD, garantie 10 ans, installation f 48h."
                        );
                        setOpen(false);
                      }}
                      style={{
                        border: "1px solid rgba(255,255,255,.18)",
                        borderRadius: 999,
                        background: "transparent",
                        color: "#cbd5e1",
                        padding: "9px 15px",
                        fontSize: 12.5,
                        cursor: "pointer",
                      }}
                    >
                      💬 Ou demander directement dans le Chat (Darija/FR)
                    </button>
                  )}
                </div>

                {buildResult && (
                  <div style={{ padding: 14, borderRadius: 14, background: "rgba(16,185,129,.12)", border: "1px solid rgba(16,185,129,.4)", fontSize: 13, display: "grid", gap: 6 }}>
                    <b style={{ color: "#34d399" }}>✅ Agent créé, entraîné et actif immédiatement !</b>
                    <div>
                      Portail client dédié :{" "}
                      <a href={buildResult.portal} target="_blank" rel="noreferrer noopener" style={{ color: "#34d399", fontWeight: 700 }}>
                        {origin}{buildResult.portal} ↗
                      </a>
                    </div>
                    <div style={{ fontSize: 12, color: "#cbd5e1" }}>
                      Clé API : <code>{buildResult.apiKey}</code> · Passez à l&apos;onglet <b>3. Plateformes & Appareils</b> pour copier son Widget Web, WhatsApp ou IoT.
                    </div>
                  </div>
                )}
              </form>
            )}

            {/* TAB 2 : ENTRAÎNER SUR DATA ENTREPRISE & TESTER */}
            {tab === "train" && (
              <div style={{ marginTop: 14, display: "grid", gap: 14 }}>
                <label style={{ display: "grid", gap: 4, fontSize: 12.5 }}>
                  <span style={{ color: "#94a3b8" }}>Sélectionnez l&apos;agent d&apos;entreprise à entraîner / tester :</span>
                  <select
                    value={selectedSlug}
                    onChange={(e) => setSelectedSlug(e.target.value)}
                    style={{ padding: "9px 12px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13.5 }}
                  >
                    {agents.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.emoji} {a.agentName} — {a.companyName} ({a.docsCount} doc(s))
                      </option>
                    ))}
                  </select>
                </label>

                {currentAgent && (
                  <div style={{ fontSize: 12, color: "#94a3b8" }}>
                    Sources déjà indexées pour <b style={{ color: "#e2e8f0" }}>{currentAgent.companyName}</b> :{" "}
                    {currentAgent.sources.length ? currentAgent.sources.join(" · ") : "Aucune source"} ·{" "}
                    <a href={`/c/${currentAgent.slug}`} target="_blank" rel="noreferrer noopener" style={{ color: "#34d399" }}>
                      Ouvrir le portail /c/{currentAgent.slug} ↗
                    </a>
                  </div>
                )}

                <form onSubmit={handleTrainAgent} style={{ display: "grid", gap: 10, padding: 14, borderRadius: 14, background: "#020617", border: "1px solid #1e293b" }}>
                  <b style={{ fontSize: 13 }}>📚 Ajouter de nouvelles données privées (RAG-Anything Multimodal) :</b>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.xlsx,.xls,.csv,.docx,.pptx,.txt,.md,.json,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setTrainFiles(e.target.files ? [...e.target.files] : [])}
                    style={{ fontSize: 12, color: "#cbd5e1" }}
                  />
                  <input
                    value={trainUrl}
                    onChange={(e) => setTrainUrl(e.target.value)}
                    placeholder="Ou URL d'une page produit / FAQ (https://…)"
                    style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#0f172a", color: "#fff", fontSize: 12.5 }}
                  />
                  <textarea
                    rows={3}
                    value={trainData}
                    onChange={(e) => setTrainData(e.target.value)}
                    placeholder="Ou collez de nouveaux tarifs, stocks, procédures internes…"
                    style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#0f172a", color: "#fff", fontSize: 12.5 }}
                  />
                  <button
                    type="submit"
                    disabled={training}
                    style={{
                      justifySelf: "start",
                      border: 0,
                      borderRadius: 999,
                      background: "#10b981",
                      color: "#052e16",
                      fontWeight: 700,
                      padding: "8px 18px",
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    {training ? "Indexation multimodale en cours…" : "➕ Entraîner l'agent sur ces données"}
                  </button>
                  {trainFeedback && <div style={{ color: "#34d399", fontSize: 12.5 }}>{trainFeedback}</div>}
                </form>

                {/* Test immédiat */}
                <div style={{ padding: 14, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", display: "grid", gap: 8 }}>
                  <b style={{ fontSize: 13 }}>🧪 Tester cet agent en direct sur ses données :</b>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      value={testQuestion}
                      onChange={(e) => setTestQuestion(e.target.value)}
                      placeholder="Posez une question client (Darija, FR, AR, EN)…"
                      style={{ flex: 1, padding: "8px 11px", borderRadius: 999, border: "1px solid #334155", background: "#0f172a", color: "#fff", fontSize: 13 }}
                    />
                    <button
                      type="button"
                      onClick={() => void askSelectedAgent()}
                      disabled={testing || !testQuestion.trim()}
                      style={{ border: 0, borderRadius: 999, background: "#38bdf8", color: "#082f49", fontWeight: 700, padding: "8px 16px", cursor: "pointer" }}
                    >
                      Tester
                    </button>
                  </div>
                  {testAnswer && (
                    <div style={{ padding: 10, borderRadius: 10, background: "#0f172a", fontSize: 13, whiteSpace: "pre-wrap", color: "#e2e8f0" }}>
                      {testAnswer}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3 : CONNECTEURS UNIVERSELS (PLATEFORMES, ENTREPRISES & APPAREILS) */}
            {tab === "connect" && (
              <div style={{ marginTop: 14, display: "grid", gap: 12, fontSize: 12.5 }}>
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ color: "#94a3b8" }}>Agent à connecter :</span>
                  <select
                    value={selectedSlug}
                    onChange={(e) => setSelectedSlug(e.target.value)}
                    style={{ padding: "8px 11px", borderRadius: 10, border: "1px solid #334155", background: "#020617", color: "#fff", fontSize: 13 }}
                  >
                    {agents.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.emoji} {a.agentName} ({a.companyName})
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ padding: 12, borderRadius: 12, background: "#020617", border: "1px solid #1e293b" }}>
                  <b style={{ color: "#34d399" }}>🌐 1. Site Web Entreprise (Shopify, WordPress, WooCommerce, HTML, React)</b>
                  <p style={{ margin: "4px 0 6px", color: "#94a3b8" }}>Collez cette seule ligne avant <code>&lt;/body&gt;</code> : la bulle de votre agent apparaît immédiatement.</p>
                  <pre style={{ margin: 0, padding: 9, borderRadius: 8, background: "#0f172a", overflowX: "auto", color: "#e2e8f0" }}>
{`<script src="${origin}/api/company-agents/${selectedSlug}/widget.js" async></script>`}
                  </pre>
                </div>

                <div style={{ padding: 12, borderRadius: 12, background: "#020617", border: "1px solid #1e293b" }}>
                  <b style={{ color: "#34d399" }}>💬 2. WhatsApp Business, Telegram, Instagram, Make, Zapier & n8n</b>
                  <p style={{ margin: "4px 0 6px", color: "#94a3b8" }}>Connectez un nœud HTTP Request dans n8n / Make / Meta Cloud API vers votre agent :</p>
                  <pre style={{ margin: 0, padding: 9, borderRadius: 8, background: "#0f172a", overflowX: "auto", color: "#e2e8f0" }}>
{`POST ${origin}/api/company-agents/${selectedSlug}/ask
Content-Type: application/json

{"question": "{{message_client}}", "device": "whatsapp"}`}
                  </pre>
                </div>

                <div style={{ padding: 12, borderRadius: 12, background: "#020617", border: "1px solid #1e293b" }}>
                  <b style={{ color: "#34d399" }}>🔌 3. Appareils, Caisses POS, Montres Connectées & IoT (ESP32 / Raspberry Pi)</b>
                  <p style={{ margin: "4px 0 8px", color: "#94a3b8" }}>
                    Mode ultra-concis automatique quand <code>{`"device": "iot"`}</code> ou <code>{`"watch"`}</code> est envoyé :
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <a
                      href={`/api/chatagent/installer?os=iot-esp32&slug=${selectedSlug}`}
                      style={{ padding: "7px 13px", borderRadius: 999, background: "#1e293b", color: "#34d399", textDecoration: "none", fontWeight: 600 }}
                    >
                      ⬇ Script MicroPython / Python (ESP32 & Raspberry Pi)
                    </a>
                    <a
                      href={`/c/${selectedSlug}?watch=1`}
                      target="_blank"
                      rel="noreferrer noopener"
                      style={{ padding: "7px 13px", borderRadius: 999, background: "#1e293b", color: "#e2e8f0", textDecoration: "none", fontWeight: 600 }}
                    >
                      ⌚ Lien direct Montre Connectée ↗
                    </a>
                    <a
                      href="/connecter"
                      target="_blank"
                      rel="noreferrer noopener"
                      style={{ padding: "7px 13px", borderRadius: 999, background: "#1e293b", color: "#cbd5e1", textDecoration: "none" }}
                    >
                      🔗 Serveur MCP & A2A (/api/mcp) ↗
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4 : INSTALLER L'APP UNIQUE "ChatAgent" PARTOUT */}
            {tab === "install" && (
              <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                <div style={{ padding: 14, borderRadius: 14, background: "rgba(16,185,129,.12)", border: "1px solid rgba(16,185,129,.35)" }}>
                  <b style={{ fontSize: 14, color: "#34d399" }}>
                    📲 Une seule application nommée « ChatAgent » sur tous vos appareils
                  </b>
                  <p style={{ margin: "6px 0 12px", fontSize: 12.5, color: "#cbd5e1" }}>
                    L&apos;application s&apos;installe sous le nom <b>ChatAgent</b> et s&apos;ouvre directement sur votre espace agent universel — PC, Mac, Linux, Android, iPhone et Smartwatch.
                  </p>
                  <button
                    type="button"
                    onClick={() => void triggerNativeInstall()}
                    style={{
                      border: 0,
                      borderRadius: 999,
                      background: "#10b981",
                      color: "#052e16",
                      fontWeight: 800,
                      padding: "10px 20px",
                      fontSize: 13.5,
                      cursor: "pointer",
                    }}
                  >
                    ⚡ Installer l&apos;App « ChatAgent » en 1 clic (PWA Native)
                  </button>
                  {installedMsg && <p style={{ margin: "8px 0 0", fontSize: 12, color: "#34d399" }}>{installedMsg}</p>}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, fontSize: 12.5 }}>
                  <a
                    href="/api/hyperstack/kits?kit=tauri"
                    style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #fb923c", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}
                  >
                    <b>🦀 Desktop Natif Rust (Tauri v2)</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>App PC/Mac ultra-légère (~3.8 Mo vs Electron) connectée au système en Rust.</span>
                    <span style={{ color: "#fb923c", fontWeight: 700 }}>⬇ ChatAgent-Tauri-Rust.zip</span>
                  </a>

                  <a
                    href="/api/chatagent/installer?os=windows"
                    style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}
                  >
                    <b>🪟 Windows 10 / 11</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Crée le raccourci Bureau <code>ChatAgent</code> et ouvre l&apos;app sans bordure.</span>
                    <span style={{ color: "#34d399", fontWeight: 700 }}>⬇ ChatAgent-Windows.bat</span>
                  </a>

                  <a
                    href="/api/chatagent/installer?os=mac"
                    style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}
                  >
                    <b>🍎 macOS (Intel & Apple Silicon)</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Lanceur natif <code>ChatAgent-Mac.command</code> en fenêtre App autonome.</span>
                    <span style={{ color: "#34d399", fontWeight: 700 }}>⬇ ChatAgent-Mac.command</span>
                  </a>

                  <a
                    href="/api/chatagent/installer?os=linux"
                    style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", color: "#f8fafc", textDecoration: "none", display: "grid", gap: 4 }}
                  >
                    <b>🐧 Linux (Ubuntu / Debian / Arch)</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Entrée système Freedesktop <code>ChatAgent.desktop</code>.</span>
                    <span style={{ color: "#34d399", fontWeight: 700 }}>⬇ ChatAgent.desktop</span>
                  </a>

                  <div style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", display: "grid", gap: 4 }}>
                    <b>📱 Android & iPhone (iOS)</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>
                      Android : bouton « Installer » ci-dessus. iPhone Safari : <b>Partager → Sur l&apos;écran d&apos;accueil</b> (nommé automatiquement <b>ChatAgent</b>).
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setWatchMode(true);
                    }}
                    style={{ padding: 13, borderRadius: 14, background: "#020617", border: "1px solid #1e293b", color: "#f8fafc", textAlign: "left", cursor: "pointer", display: "grid", gap: 4 }}
                  >
                    <b>⌚ Smartwatch (Watch OS / Wear OS)</b>
                    <span style={{ color: "#94a3b8", fontSize: 11.5 }}>Interface ronde OLED vocale optimisée pour poignet (<code>/chat?watch=1</code>).</span>
                    <span style={{ color: "#34d399", fontWeight: 700 }}>Ouvrir Mode Watch →</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
