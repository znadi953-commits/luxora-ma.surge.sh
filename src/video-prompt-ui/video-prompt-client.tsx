"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const MODEL_OPTIONS = [
  { id: "kling", label: "Kling 2.x", hint: "Multi-shot" },
  { id: "veo3", label: "Veo 3 / 3.1", hint: "Audio natif" },
  { id: "seedance", label: "Seedance 1.0 pro", hint: "8–10 s" },
  { id: "runway", label: "Runway Gen-4", hint: "I2V / T2V" },
  { id: "studio", label: "Studio (gratuit)", hint: "1 plan 3–5 s" },
] as const;

const LANG_OPTIONS = [
  { id: "fr", label: "Français" },
  { id: "da", label: "Darija" },
  { id: "en", label: "English" },
] as const;

const EXAMPLES = [
  "Outfit swap dans le miroir d'un atelier boutique, 4 looks streetwear, lumière froide, finale luxury cover shot",
  "Product swap d'une montre de luxe sur une table en marbre, match cut, même lumière, zéro mouvement de caméra",
  "Voiture rally rétro cel-shaded en drift à travers une forêt, vue cockpit puis extérieur, 8 shots en 12 secondes",
  "Transformation d'un café en cosmos : même plan fixe, le monde tourne autour et devient une galaxie",
];

type HistoryItem = { idea: string; at: string };

function splitBlocks(pack: string): { kind: "text" | "code"; content: string }[] {
  const parts: { kind: "text" | "code"; content: string }[] = [];
  const regex = /```([a-z]*\n)?([\s\S]*?)```/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pack)) !== null) {
    const before = pack.slice(last, match.index).trim();
    if (before) parts.push({ kind: "text", content: before });
    const code = (match[2] ?? "").trim();
    if (code) parts.push({ kind: "code", content: code });
    last = match.index + match[0].length;
  }
  const tail = pack.slice(last).trim();
  if (tail) parts.push({ kind: "text", content: tail });
  return parts.length ? parts : [{ kind: "text", content: pack }];
}

export function VideoPromptClient() {
  const [idea, setIdea] = useState("");
  const [model, setModel] = useState<string>("kling");
  const [language, setLanguage] = useState<string>("fr");
  const [keyword, setKeyword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [pack, setPack] = useState<string | null>(null);
  const [meta, setMeta] = useState<string>("");
  const [copied, setCopied] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("zin-video-prompt-history");
      if (raw) setHistory(JSON.parse(raw) as HistoryItem[]);
    } catch { /* ignore */ }
  }, []);

  const blocks = useMemo(() => (pack ? splitBlocks(pack) : []), [pack]);

  const saveHistory = useCallback((text: string) => {
    setHistory((prev) => {
      const next = [{ idea: text.slice(0, 120), at: new Date().toISOString() }, ...prev].slice(0, 5);
      try { window.localStorage.setItem("zin-video-prompt-history", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const generate = useCallback(async () => {
    const trimmed = idea.trim();
    if (trimmed.length < 6) {
      setError("Décris ton idée en une phrase (6 caractères minimum).");
      return;
    }
    setBusy(true);
    setError("");
    setPack(null);
    try {
      const res = await fetch("/api/video-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: trimmed, model, language, keyword: keyword.trim() || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; pack?: string; error?: string; provider?: string; model?: string; balance?: number | null };
      if (res.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (!res.ok || !data.ok || !data.pack) throw new Error(data.error || `Échec de la génération (${res.status})`);
      setPack(data.pack);
      setMeta(`Généré par ${data.provider ?? "auto"} / ${data.model ?? "auto"}${typeof data.balance === "number" ? ` · solde : ${data.balance.toLocaleString("fr-MA")} jetons` : ""}`);
      saveHistory(trimmed);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [idea, model, language, keyword, saveHistory]);

  const copy = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  }, []);

  const download = useCallback(() => {
    if (!pack) return;
    const blob = new Blob([pack], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "video-prompt-pack.md";
    a.click();
    URL.revokeObjectURL(url);
  }, [pack]);

  return (
    <main className="vp-page">
      <style>{`
        .vp-page { min-height: 100vh; background: radial-gradient(1100px 520px at 70% -10%, rgba(255,209,102,.14), transparent 60%), #0b0d13; color: #f1f5f9; padding: 40px 20px 80px; }
        .vp-wrap { max-width: 1060px; margin: 0 auto; }
        .vp-badge { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; color: #ffd166; border: 1px solid rgba(255,209,102,.4); border-radius: 999px; padding: 6px 14px; }
        h1.vp-h1 { margin: 18px 0 8px; font-size: clamp(34px, 6vw, 58px); line-height: 1.02; font-weight: 900; letter-spacing: -0.03em; }
        h1.vp-h1 span { color: #ffd166; }
        .vp-sub { color: #94a3b8; font-size: 16px; max-width: 640px; line-height: 1.6; }
        .vp-grid { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 22px; margin-top: 28px; align-items: start; }
        @media (max-width: 900px) { .vp-grid { grid-template-columns: 1fr; } }
        .vp-card { background: rgba(255,255,255,.03); border: 1px solid rgba(148,163,184,.18); border-radius: 20px; padding: 22px; }
        label.vp-label { display: grid; gap: 8px; font-size: 13px; font-weight: 700; color: #cbd5e1; margin-bottom: 16px; }
        textarea.vp-input, input.vp-input { width: 100%; background: #0f1420; border: 1px solid #2a3450; border-radius: 14px; color: #f8fafc; padding: 13px 14px; font-size: 15px; line-height: 1.55; resize: vertical; box-sizing: border-box; }
        textarea.vp-input:focus, input.vp-input:focus { outline: 2px solid rgba(255,209,102,.55); border-color: transparent; }
        .vp-pills { display: flex; flex-wrap: wrap; gap: 8px; }
        .vp-pill { padding: 8px 13px; border-radius: 999px; border: 1px solid #2a3450; background: #0f1420; color: #cbd5e1; font-size: 13px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: baseline; gap: 6px; }
        .vp-pill small { color: #64748b; font-size: 11px; font-weight: 600; }
        .vp-pill.active { background: #ffd166; color: #111827; border-color: #ffd166; }
        .vp-pill.active small { color: #614c00; }
        .vp-example { text-align: start; background: transparent; border: 1px dashed rgba(148,163,184,.35); color: #94a3b8; border-radius: 12px; padding: 9px 12px; font-size: 12.5px; cursor: pointer; line-height: 1.5; }
        .vp-example:hover { border-color: #ffd166; color: #e2e8f0; }
        .vp-cta { width: 100%; padding: 16px; border: none; border-radius: 16px; background: linear-gradient(135deg, #ffd166, #f59e0b); color: #111827; font-weight: 900; font-size: 17px; cursor: pointer; letter-spacing: .01em; box-shadow: 0 12px 32px rgba(255,209,102,.28); }
        .vp-cta:disabled { opacity: .55; cursor: wait; }
        .vp-error { margin-top: 12px; padding: 11px 14px; border-radius: 12px; background: rgba(239,68,68,.14); border: 1px solid #ef4444; color: #fca5a5; font-size: 13.5px; }
        .vp-out { min-height: 420px; }
        .vp-block-text { white-space: pre-wrap; line-height: 1.75; font-size: 15px; color: #e2e8f0; }
        .vp-block-code { position: relative; background: #05070d; border: 1px solid rgba(255,209,102,.3); border-radius: 14px; padding: 16px 16px 16px; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 12px; line-height: 1.65; color: #fef9c3; white-space: pre-wrap; margin: 14px 0; }
        .vp-code-btn { position: absolute; top: 8px; right: 8px; font-size: 11px; font-weight: 800; border: 1px solid rgba(255,209,102,.4); background: rgba(255,209,102,.1); color: #ffd166; border-radius: 8px; padding: 4px 9px; cursor: pointer; }
        .vp-toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
        .vp-tool { font-size: 12.5px; font-weight: 800; border-radius: 10px; border: 1px solid #2a3450; background: #0f1420; color: #cbd5e1; padding: 8px 12px; cursor: pointer; text-decoration: none; }
        .vp-tool:hover { border-color: #ffd166; color: #ffd166; }
        .vp-empty { display: grid; place-items: center; text-align: center; color: #475569; padding: 70px 20px; gap: 10px; }
        .vp-meta { font-size: 12px; color: #64748b; margin: 4px 0 14px; }
        .vp-history { margin-top: 14px; display: grid; gap: 6px; }
        .vp-history-item { font-size: 12px; color: #94a3b8; background: #0f1420; border: 1px solid #1e293b; border-radius: 10px; padding: 8px 10px; cursor: pointer; text-align: start; }
        .vp-history-item:hover { color: #e2e8f0; border-color: #ffd166; }
        @media print {
          .vp-page { background: #fff; color: #111; padding: 0; }
          .vp-grid, .vp-toolbar, .vp-history, .vp-cta, h1.vp-h1 span, .vp-badge, .vp-sub, form.vp-form { display: none !important; }
          .vp-card { border: none; background: #fff; }
          .vp-block-text { color: #111; }
          .vp-block-code { background: #f8fafc; color: #111; border: 1px solid #ddd; }
        }
      `}</style>

      <div className="vp-wrap">
        <span className="vp-badge">⚡ Studio VIDÉO IA</span>
        <h1 className="vp-h1">
          Une idée. <span>Un prompt horodaté.</span>
        </h1>
        <p className="vp-sub">
          Écris ton idée en Darija, en français ou en anglais — le studio produit le prompt vidéo multi-shot chronométré (<em>0.0–1.5s → 13s</em>) pour Kling / Veo 3 / Seedance / Runway, plus la caption, le keyword « Comment … » et la shot list de montage. Même technique que le post « The Prompt ».
        </p>

        <div className="vp-grid">
          <form
            className="vp-form vp-card"
            onSubmit={(e) => {
              e.preventDefault();
              void generate();
            }}
          >
            <label className="vp-label">
              1 · Ton idée de vidéo
              <textarea
                className="vp-input"
                rows={3}
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Ex. : outfit swap dans le miroir d'un atelier boutique, 4 looks, lumière froide…"
              />
            </label>

            <div className="vp-pills" style={{ marginBottom: 16 }}>
              {EXAMPLES.map((example) => (
                <button key={example} type="button" className="vp-example" onClick={() => setIdea(example)}>
                  {example}
                </button>
              ))}
            </div>

            <label className="vp-label">
              2 · Modèle cible
              <div className="vp-pills">
                {MODEL_OPTIONS.map((option) => (
                  <button key={option.id} type="button" className={`vp-pill${model === option.id ? " active" : ""}`} onClick={() => setModel(option.id)}>
                    {option.label} <small>{option.hint}</small>
                  </button>
                ))}
              </div>
            </label>

            <label className="vp-label">
              3 · Langue de la réponse
              <div className="vp-pills">
                {LANG_OPTIONS.map((option) => (
                  <button key={option.id} type="button" className={`vp-pill${language === option.id ? " active" : ""}`} onClick={() => setLanguage(option.id)}>
                    {option.label}
                  </button>
                ))}
              </div>
            </label>

            <label className="vp-label">
              4 · Keyword « Comment … » <span style={{ fontWeight: 400, color: "#64748b" }}>(optionnel — sinon le studio choisit)</span>
              <input
                className="vp-input"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))}
                placeholder="MOVER, SWAP, RALLY…"
                autoCapitalize="characters"
              />
            </label>

            <button type="submit" className="vp-cta" disabled={busy}>
              {busy ? "⏳ Le studio écrit ton prompt…" : "🎬 Générer le pack vidéo"}
            </button>
            {authRequired ? (
              <div style={{ marginTop: 12, padding: "13px 15px", borderRadius: 12, background: "rgba(255,209,102,.1)", border: "1px solid rgba(255,209,102,.4)", fontSize: 13.5, lineHeight: 1.7 }}>
                🔐 <strong>Compte requis pour générer.</strong> Le pack est écrit par les modèles du studio (jetons) — <Link href="/login" style={{ color: "#ffd166", fontWeight: 800 }}>connecte-toi</Link> ou <Link href="/signup" style={{ color: "#ffd166", fontWeight: 800 }}>crée ton compte gratuit</Link>, puis reviens sur cette page.
              </div>
            ) : null}
            {error ? <div className="vp-error">{error}</div> : null}
            <p style={{ fontSize: 12, color: "#475569", marginTop: 10, lineHeight: 1.5 }}>
              Coût : 1 message chat (jetons). Compte requis — <Link href="/login" style={{ color: "#ffd166" }}>connecte-toi</Link> ou <Link href="/signup" style={{ color: "#ffd166" }}>crée ton compte</Link>. Le prompt vidéo lui-même est en anglais, prêt à coller.
            </p>

            {history.length > 0 ? (
              <div className="vp-history">
                <div style={{ fontSize: 11, fontWeight: 800, color: "#64748b", letterSpacing: ".12em", textTransform: "uppercase" }}>Récemment</div>
                {history.map((item) => (
                  <button key={item.at + item.idea} type="button" className="vp-history-item" onClick={() => setIdea(item.idea)}>
                    {item.idea}
                  </button>
                ))}
              </div>
            ) : null}
          </form>

          <section className="vp-card vp-out" aria-live="polite">
            {pack ? (
              <>
                <div className="vp-toolbar">
                  <button type="button" className="vp-tool" onClick={() => void copy(pack, "pack")}> {copied === "pack" ? "✅ Copié !" : "📋 Copier tout"} </button>
                  <button type="button" className="vp-tool" onClick={download}>⬇️ Télécharger .md</button>
                  <button type="button" className="vp-tool" onClick={() => window.print()}>🖨️ PDF / Imprimer</button>
                  <Link className="vp-tool" href="/chat">💬 Continuer dans /chat</Link>
                  <Link className="vp-tool" href="/films">🎞️ Films (canvas)</Link>
                </div>
                <div className="vp-meta">{meta}</div>
                {blocks.map((block, index) =>
                  block.kind === "code" ? (
                    <div key={index} className="vp-block-code">
                      <button type="button" className="vp-code-btn" onClick={() => void copy(block.content, `code-${index}`)}>
                        {copied === `code-${index}` ? "✅ Copié" : "Copier le prompt"}
                      </button>
                      {block.content}
                    </div>
                  ) : (
                    <div key={index} className="vp-block-text">{block.content}</div>
                  ),
                )}
              </>
            ) : (
              <div className="vp-empty">
                <div style={{ fontSize: 56 }}>🎬</div>
                <div style={{ fontSize: 17, fontWeight: 800, color: "#cbd5e1" }}>Ton pack apparaîtra ici</div>
                <div style={{ fontSize: 13, lineHeight: 1.7, maxWidth: 340 }}>
                  Prompt horodaté par <strong>beats</strong> (0.0–1.5s …), bible de style, CTA « Comment KEYWORD », shot list de montage — prêt à coller dans Seedance / Kling / Veo.
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
