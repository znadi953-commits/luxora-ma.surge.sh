"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { useSession } from "./session-store";

type Moment = { index: number; start: number; end: number; hook: string; score: number; why: string };
type Downloads = { cutsJson: string; renderSh: string; readme: string; captionsSrt: string; previewSrt: string };
type Result = {
  ok: true;
  via: "llm" | "heuristic";
  provider?: string;
  model?: string;
  duration: number;
  cues: number;
  moments: Moment[];
  note: string;
  downloads: Downloads;
};

const PRESETS = [
  { id: "punchy", label: "Punchy", hint: "blanc bold + contour noir, hook jaune" },
  { id: "boxed", label: "Boxed", hint: "texte noir sur bloc blanc" },
  { id: "clean", label: "Clean", hint: "blanc discret, outline fin" },
] as const;

const LAYOUTS = [
  { id: "crop", label: "Crop 9:16", hint: "recadrage centré — الأسرع" },
  { id: "blur", label: "Blur pad", hint: "fond flouté + vidéo entière" },
] as const;

const EXTERNAL_SOURCES = [
  { label: "Vasya1996/reels-factory — le « plugin Claude Code » russe (HeyGen + ElevenLabs, split/fullscreen/avatar)", url: "https://github.com/Vasya1996/reels-factory" },
  { label: "ontrailai/clipping — le pipeline GTA : scout → score moments → cut 9:16 → captions → post", url: "https://github.com/esb0205/clipping" },
  { label: "StudioDecodeDiffusion/reels-factory — rendu Remotion, file d'attente + validation e-mail", url: "https://github.com/StudioDecodeDiffusion/reels-factory" },
  { label: "Mikhailmaga/reels-factory-skill — Remotion + Whisper local (Codex skill)", url: "https://github.com/Mikhailmaga/reels-factory-skill" },
  { label: "abhisirsat/gta6-cloud-clipper — « cloud factory » sur GitHub Actions (watcher 24/7)", url: "https://github.com/abhisirsat/gta6-cloud-clipper" },
];

function fmt(t: number): string {
  const s = Math.max(0, Math.floor(t));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function blobDownload(name: string, text: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReelsFactoryClient() {
  const { me, loaded } = useSession();
  const [srt, setSrt] = useState("");
  const [brand, setBrand] = useState("");
  const [count, setCount] = useState(3);
  const [preset, setPreset] = useState<(typeof PRESETS)[number]["id"]>("punchy");
  const [layout, setLayout] = useState<(typeof LAYOUTS)[number]["id"]>("crop");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const analyze = useCallback(async () => {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/reels/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ srt, transcript: srt, brand, count, preset, layout }),
      });
      const data = (await response.json().catch(() => ({}))) as Result & { error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error ?? `Erreur ${response.status}`);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [srt, brand, count, preset, layout]);

  const onSrtFile = useCallback((file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setSrt(String(reader.result ?? ""));
    reader.readAsText(file);
  }, []);

  const duration = result?.duration ?? 0;
  const timeline = useMemo(() => {
    if (!result || duration <= 0) return null;
    const W = 1000, H = 46;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: f * W, label: fmt(f * duration) }));
    return { W, H, ticks };
  }, [result, duration]);

  if (loaded && !me) {
    return (
      <main className="rfc-shell">
        <div className="rfc-card rfc-center">
          <h1 className="rfc-title">⚡ REELS FACTORY</h1>
          <p className="rfc-sub">Zone administrateur — connecte-toi d'abord.</p>
          <Link className="rfc-btn rfc-btn-primary" href="/login">Se connecter</Link>
        </div>
        <RfcStyles />
      </main>
    );
  }
  if (loaded && me && me.role !== "admin") {
    return (
      <main className="rfc-shell">
        <div className="rfc-card rfc-center">
          <h1 className="rfc-title">⚡ REELS FACTORY</h1>
          <p className="rfc-sub">هاد الأداة خاصة بالمالك (admin) فقط.</p>
          <Link className="rfc-btn" href="/chat">Retour au chat</Link>
        </div>
        <RfcStyles />
      </main>
    );
  }

  return (
    <main className="rfc-shell">
      {/* ── barre haute façon « suite de montage » ── */}
      <header className="rfc-topbar">
        <div className="rfc-brand">
          <span className="rfc-mark">⚡</span>
          <span className="rfc-title">REELS&nbsp;FACTORY</span>
          <span className="rfc-tag">ZIN × LUXORA</span>
        </div>
        <nav className="rfc-menu" aria-hidden>
          <span>Capture</span><span className="on">Analyze</span><span>Cut</span><span>Finish</span><span>Check</span>
        </nav>
        <span className="rfc-beta">BETA · OB-1.0</span>
      </header>

      <div className="rfc-grid">
        {/* ── colonne gauche : la source ── */}
        <section className="rfc-panel">
          <h2 className="rfc-h2">01 · SOURCE <em>— خرجات la vidéo 9:16 b coupe parfaite</em></h2>
          <label className="rfc-label" htmlFor="rfc-srt">Sous-titres .srt ou transcript horodaté (obligatoire)</label>
          <textarea
            id="rfc-srt"
            className="rfc-textarea"
            spellCheck={false}
            placeholder={"Colle ici les sous-titres (.srt) :\n1\n00:00:00,000 --> 00:00:04,000\nأول جملة…\n\n…ou un transcript horodaté :\n[00:12] والله ما صدقت\n[00:45] ها هو الأفضل"}
            value={srt}
            onChange={(e) => setSrt(e.target.value)}
          />
          <div className="rfc-file-row">
            <label className="rfc-file">
              <input type="file" accept=".srt,.vtt,.txt" onChange={(e) => onSrtFile(e.target.files?.[0])} hidden />
              ⬆ Charger un .srt
            </label>
            <span className="rfc-hint">sans timecodes → l'analyse refuse (honnête, jamais de timecodes inventés)</span>
          </div>

          <label className="rfc-label" htmlFor="rfc-brand">Produit / CTA (optionnel)</label>
          <input id="rfc-brand" className="rfc-input" placeholder="ex. : Les sites Luxora Studio, CTA « اطلب عرض »" value={brand} onChange={(e) => setBrand(e.target.value)} />

          <div className="rfc-row">
            <div className="rfc-field">
              <label className="rfc-label" htmlFor="rfc-count">Moments</label>
              <select id="rfc-count" className="rfc-input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div className="rfc-field">
              <label className="rfc-label">Langue hooks</label>
              <div className="rfc-pill static">fr · الدارجة مقبولة فالسياق</div>
            </div>
          </div>

          <div className="rfc-label">Layout 9:16</div>
          <div className="rfc-pillset">
            {LAYOUTS.map((l) => (
              <button key={l.id} type="button" title={l.hint} className={`rfc-pill ${layout === l.id ? "on" : ""}`} onClick={() => setLayout(l.id)}>{l.label}</button>
            ))}
          </div>

          <div className="rfc-label">Style captions</div>
          <div className="rfc-pillset">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" title={p.hint} className={`rfc-pill ${preset === p.id ? "on" : ""}`} onClick={() => setPreset(p.id)}>{p.label}</button>
            ))}
          </div>

          <button type="button" className="rfc-btn rfc-btn-primary rfc-go" disabled={busy || srt.trim().length < 20} onClick={analyze}>
            {busy ? "⏳ Ghadi n-analyser…" : "✂️ حلّل واختار أحسن moments"}
          </button>
          {error ? <div className="rfc-error">{error}</div> : null}
        </section>

        {/* ── colonne droite : le plan de coupe ── */}
        <section className="rfc-panel">
          <h2 className="rfc-h2">02 · CUT LIST <em>{result ? `— ${result.cues} répliques · ${result.duration}s · via ${result.via === "llm" ? `LLM ${result.provider ?? ""}` : "heuristique"}` : "— en attente de sous-titres"}</em></h2>

          {!result && !busy ? (
            <div className="rfc-empty">
              <div className="rfc-empty-icon">🎬</div>
              <p>الصق les sous-titres ديال الفيديو الطويل، وهنا غادي تبان لائحة اللحظات + score + hook — جاهزة للتحميل والمونتاج.</p>
              <p className="rfc-hint">نفس اللي دارو في « GTA 6 reels factory » — بلا ما نكذبو: دابا هنا كنحللو فقط؛ الرندر كاين محلياً ب ffmpeg (شوف 04 · LOCAL RENDER).</p>
            </div>
          ) : null}

          {result ? (
            <>
              {/* timeline SVG */}
              {timeline ? (
                <svg className="rfc-timeline" viewBox={`0 0 ${timeline.W} ${timeline.H}`} role="img" aria-label="Timeline des moments détectés">
                  <rect x={0} y={14} width={timeline.W} height={16} rx={8} fill="#1d2436" />
                  {result.moments.map((m) => {
                    const x = (m.start / duration) * timeline.W;
                    const w = Math.max(18, ((m.end - m.start) / duration) * timeline.W);
                    return (
                      <g key={m.index}>
                        <rect x={x} y={12} width={w} height={20} rx={6} fill="#a3e635" opacity={0.9} />
                        <text x={x + w / 2} y={26.5} textAnchor="middle" fontSize={13} fontWeight={800} fill="#0d0f14" fontFamily="ui-monospace, monospace">#{m.index}</text>
                      </g>
                    );
                  })}
                  {timeline.ticks.map((t, i) => (
                    <text key={i} x={Math.min(Math.max(t.x, 18), timeline.W - 18)} y={timeline.H - 1} textAnchor="middle" fontSize={11} fill="#8b93ad" fontFamily="ui-monospace, monospace">{t.label}</text>
                  ))}
                </svg>
              ) : null}

              <p className="rfc-note">{result.note}</p>

              {/* cartes moments */}
              <div className="rfc-moments">
                {result.moments.length === 0 ? <p className="rfc-hint">ماكاينش moment قوي فهاد الحلقة — جرّب فيديو فيه أحداث/كلام أكثر.</p> : null}
                {result.moments.map((m) => (
                  <article className="rfc-moment" key={m.index}>
                    <div className="rfc-tc">
                      <span className="rfc-tc-in">{fmt(m.start)}</span>
                      <span className="rfc-tc-arrow">→</span>
                      <span className="rfc-tc-out">{fmt(m.end)}</span>
                      <span className="rfc-tc-dur">{Math.round(m.end - m.start)}s</span>
                    </div>
                    <div className="rfc-moment-body">
                      <div className="rfc-score" aria-label={`score ${m.score}/100`}>
                        <div className="rfc-score-bar" style={{ width: `${Math.min(100, Math.max(2, m.score))}%` }} />
                        <span>{m.score}</span>
                      </div>
                      <div className="rfc-hook">
                        <span>{m.hook}</span>
                        <button type="button" className="rfc-copy" onClick={() => { void navigator.clipboard?.writeText(m.hook); setCopied(m.index); window.setTimeout(() => setCopied(null), 1500); }}>
                          {copied === m.index ? "✓" : "⧉"}
                        </button>
                      </div>
                      <p className="rfc-why">{m.why}</p>
                    </div>
                  </article>
                ))}
              </div>

              {/* téléchargements */}
              <div className="rfc-downloads">
                <button type="button" className="rfc-dl" onClick={() => blobDownload("cuts.json", result.downloads.cutsJson, "application/json")}>⬇ cuts.json</button>
                <button type="button" className="rfc-dl" onClick={() => blobDownload("render.sh", result.downloads.renderSh, "text/x-sh")}>⬇ render.sh</button>
                <button type="button" className="rfc-dl" onClick={() => blobDownload("captions.srt", result.downloads.captionsSrt, "application/x-subrip")}>⬇ captions.srt</button>
                <button type="button" className="rfc-dl" onClick={() => blobDownload("aperçu-moment-1.srt", result.downloads.previewSrt, "application/x-subrip")}>⬇ aperçu .srt</button>
                <button type="button" className="rfc-dl" onClick={() => blobDownload("README-ZIN-REELS.txt", result.downloads.readme, "text/plain")}>⬇ README</button>
              </div>
            </>
          ) : null}
        </section>
      </div>

      {/* ── pied honnête : local render + sources ── */}
      <footer className="rfc-footer">
        <div className="rfc-foot-col">
          <h3 className="rfc-h3">03 · شنو حقيقي وشنو لا (باش ما نكذبوش على روحك)</h3>
          <ul className="rfc-honest">
            <li><b>باش كاين دابا:</b> تحليل ذكي للّقطات (LLM ديال studio أو sélecteur déterministe) + cut list + captions — مجاناً هنا.</li>
            <li><b>ماشي هنا:</b> الرندر ديال 1080×1920 — browser ما يقدرش، وVercel serverless كذلك (300s / 4.5Mo). الرندر كيخدم ب <code>ffmpeg</code> محلياً أو على runner (GitHub Actions مثلاً) — نفس « cloud factory » ديال الناس للي كايعطي نفس النتيجة.</li>
            <li><b>ما كاينش:</b> نشر أوتوماتيكي فــ Instagram/TikTok — الرفع يتم يدوياً أو عبر API ديالك بموافقتك.</li>
            <li><b>Scoring:</b> heuristique (débit de parole + marqueurs d'excitation) أو LLM — قادة للإقناع، ماشي ضمانة « مليون مشاهدة ».</li>
          </ul>
        </div>
        <div className="rfc-foot-col">
          <h3 className="rfc-h3">04 · LOCAL RENDER — نفس النتيجة كاملة</h3>
          <pre className="rfc-code">{`pip install static-ffmpeg   # si ffmpeg غير مثبت
python3 tools/reels_factory/reels.py probe  VIDEO.mp4
python3 tools/reels_factory/reels.py analyze VIDEO.mp4 --srt subs.srt --count 3
python3 tools/reels_factory/reels.py render  VIDEO.mp4 --cuts cuts.json --srt subs.srt --layout ${layout} --preset ${preset}
python3 tools/reels_factory/reels.py verify  reels-out/   # qa.json + 1080x1920`}</pre>
          <p className="rfc-hint">تم التستييف هنا: 75 ثانية فيديو توليف → 3 ريلز 1080×1920 (16–18s، −14 LUFS) ✓</p>
        </div>
        <div className="rfc-foot-col">
          <h3 className="rfc-h3">05 · المصادر الخارجية (إنجليزية — ليست تبعية ولا affiliation)</h3>
          <ul className="rfc-sources">
            {EXTERNAL_SOURCES.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.label}</a></li>
            ))}
          </ul>
        </div>
      </footer>
      <RfcStyles />
    </main>
  );
}

function RfcStyles() {
  return (
    <style>{`
      .rfc-shell { min-height: 100dvh; background: #0d0f14; color: #e7eaf3; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding: 0 0 48px; }
      .rfc-topbar { display: flex; align-items: center; gap: 18px; padding: 14px 22px; border-bottom: 1px solid #1e2433; background: linear-gradient(180deg, #11141c 0%, #0d0f14 100%); position: sticky; top: 0; z-index: 20; backdrop-filter: blur(6px); }
      .rfc-brand { display: flex; align-items: center; gap: 10px; }
      .rfc-mark { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; background: linear-gradient(135deg, #fb923c, #f97316); font-size: 16px; }
      .rfc-title { font-weight: 800; letter-spacing: 0.14em; font-size: 15px; }
      .rfc-tag { font-size: 10px; color: #a3e635; border: 1px solid #2c3a12; background: #141a06; padding: 3px 8px; border-radius: 999px; letter-spacing: .08em; }
      .rfc-menu { display: flex; gap: 4px; margin-inline: auto; }
      .rfc-menu span { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: #7c869e; padding: 6px 12px; border-radius: 6px; border: 1px solid transparent; }
      .rfc-menu span.on { color: #0d0f14; background: #a3e635; border-color: #a3e635; font-weight: 700; }
      .rfc-beta { font-size: 10px; color: #fb923c; letter-spacing: .12em; }
      .rfc-grid { display: grid; grid-template-columns: minmax(340px, 5fr) minmax(420px, 7fr); gap: 14px; padding: 18px 22px; }
      @media (max-width: 1080px) { .rfc-grid { grid-template-columns: 1fr; } .rfc-menu { display: none; } }
      .rfc-panel { background: #141824; border: 1px solid #232a3d; border-radius: 14px; padding: 18px; box-shadow: 0 12px 40px rgba(0,0,0,.35); display: flex; flex-direction: column; gap: 10px; }
      .rfc-h2 { font-size: 12px; letter-spacing: .18em; text-transform: uppercase; color: #8b93ad; margin: 0 0 4px; font-weight: 700; }
      .rfc-h2 em { font-style: normal; color: #a3e635; text-transform: none; letter-spacing: .02em; font-weight: 500; }
      .rfc-label { font-size: 11px; color: #aeb6cd; letter-spacing: .05em; text-transform: uppercase; }
      .rfc-textarea { width: 100%; min-height: 190px; resize: vertical; background: #0d1017; color: #d8ffe0; border: 1px solid #232a3d; border-radius: 10px; padding: 12px; font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; direction: auto; }
      .rfc-textarea:focus, .rfc-input:focus { outline: 2px solid #a3e63566; border-color: #a3e635; }
      .rfc-input { background: #0d1017; border: 1px solid #232a3d; border-radius: 10px; color: #e7eaf3; padding: 10px 12px; font-size: 13px; width: 100%; }
      .rfc-file-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .rfc-file { cursor: pointer; font-size: 12px; color: #0d0f14; background: #e7eaf3; border-radius: 8px; padding: 8px 12px; font-weight: 700; }
      .rfc-hint { font-size: 11px; color: #79829c; }
      .rfc-row { display: flex; gap: 12px; }
      .rfc-field { flex: 1; display: flex; flex-direction: column; gap: 6px; }
      .rfc-pillset { display: flex; gap: 8px; flex-wrap: wrap; }
      .rfc-pill { cursor: pointer; background: #0d1017; color: #cdd3e6; border: 1px solid #2b3350; border-radius: 999px; padding: 7px 14px; font-size: 12px; transition: all .15s ease; }
      .rfc-pill:hover { border-color: #a3e635; color: #fff; }
      .rfc-pill.on { background: #a3e635; border-color: #a3e635; color: #0d0f14; font-weight: 800; }
      .rfc-pill.static { cursor: default; align-self: flex-start; }
      .rfc-go { margin-top: 6px; font-size: 15px; padding: 14px 18px; }
      .rfc-btn { display: inline-flex; align-items: center; gap: 8px; border: 1px solid #2b3350; background: #0d1017; color: #e7eaf3; border-radius: 10px; padding: 10px 16px; font-size: 13px; cursor: pointer; text-decoration: none; transition: transform .12s ease, border-color .12s ease; }
      .rfc-btn:hover { transform: translateY(-1px); border-color: #a3e635; }
      .rfc-btn-primary { background: linear-gradient(135deg, #a3e635, #65a30d); border: none; color: #0d0f14; font-weight: 800; }
      .rfc-btn-primary:disabled { opacity: .5; cursor: not-allowed; transform: none; }
      .rfc-error { background: #2a0f0f; border: 1px solid #7f1d1d; color: #fca5a5; border-radius: 10px; padding: 10px 12px; font-size: 12px; }
      .rfc-empty { border: 1px dashed #2b3350; border-radius: 12px; padding: 28px 18px; text-align: center; color: #aeb6cd; display: flex; flex-direction: column; gap: 10px; align-items: center; }
      .rfc-empty-icon { font-size: 38px; }
      .rfc-timeline { width: 100%; background: #0d1017; border: 1px solid #232a3d; border-radius: 12px; padding: 6px; }
      .rfc-note { font-size: 11px; color: #8b93ad; margin: 0; }
      .rfc-moments { display: flex; flex-direction: column; gap: 10px; }
      .rfc-moment { display: flex; gap: 14px; background: #0f1420; border: 1px solid #232a3d; border-radius: 12px; padding: 12px; }
      .rfc-tc { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; background: #0d0f14; border-radius: 10px; padding: 10px 12px; min-width: 96px; border: 1px solid #1e2433; }
      .rfc-tc-in, .rfc-tc-out { font: 800 17px/1 ui-monospace, SFMono-Regular, Menlo, monospace; color: #a3e635; }
      .rfc-tc-arrow { color: #4b5563; font-size: 11px; }
      .rfc-tc-dur { font-size: 10px; color: #79829c; margin-top: 2px; }
      .rfc-moment-body { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      .rfc-score { position: relative; height: 18px; background: #1d2436; border-radius: 999px; overflow: hidden; }
      .rfc-score-bar { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #65a30d, #a3e635); border-radius: 999px; transition: width .5s ease; }
      .rfc-score span { position: absolute; right: 10px; top: 1px; font: 700 11px/16px ui-monospace, monospace; color: #e7eaf3; }
      .rfc-hook { display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #191304; border: 1px solid #3b2f0b; border-radius: 8px; padding: 8px 10px; color: #fef08a; font-weight: 700; font-size: 13px; }
      .rfc-copy { background: transparent; border: none; color: #fde68a; cursor: pointer; font-size: 13px; }
      .rfc-why { margin: 0; font-size: 11px; color: #9aa3bd; }
      .rfc-downloads { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
      .rfc-dl { cursor: pointer; background: #101826; color: #7dd3fc; border: 1px solid #1e3a4f; padding: 8px 12px; font-size: 12px; border-radius: 8px; }
      .rfc-dl:hover { border-color: #7dd3fc; }
      .rfc-footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; padding: 0 22px; }
      @media (max-width: 1080px) { .rfc-footer { grid-template-columns: 1fr; } }
      .rfc-foot-col { background: #10141d; border: 1px solid #1e2433; border-radius: 14px; padding: 16px; }
      .rfc-h3 { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #8b93ad; margin: 0 0 8px; }
      .rfc-honest { margin: 0; padding-inline-start: 16px; font-size: 12px; color: #c4cbde; display: flex; flex-direction: column; gap: 8px; }
      .rfc-honest b { color: #e7eaf3; }
      .rfc-code { background: #0d1017; border: 1px solid #232a3d; border-radius: 10px; padding: 10px 12px; font: 11px/1.7 ui-monospace, Menlo, monospace; color: #86efac; white-space: pre-wrap; direction: ltr; text-align: left; }
      .rfc-sources { margin: 0; padding-inline-start: 16px; font-size: 11px; display: flex; flex-direction: column; gap: 6px; }
      .rfc-sources a { color: #7dd3fc; text-decoration: none; }
      .rfc-sources a:hover { text-decoration: underline; }
      .rfc-center { max-width: 440px; margin: 15vh auto; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
      .rfc-card { background: #141824; border: 1px solid #232a3d; border-radius: 16px; padding: 28px; }
      .rfc-sub { color: #aeb6cd; margin: 0; }
    `}</style>
  );
}
