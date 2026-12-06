"use client";

/* Zin Réalisateur — وكيل الفيديو الواحد: فكرة / prompt / رابط / PDF ← فيلم كامل + pack publication.
   كيعلم من realizzations السابقة (localStorage key «zin-realisations») — أمثلة prompt برك، ماشي fine-tuning. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { prepareFile } from "@/chat-pro/attachments";
import {
  RECORD_FORMATS, RECORD_SECONDS, looksRecordable, recordErrorText, recordSize, videoHint, withRecorder,
  type RecordFormat, type RecordMessage,
} from "@/router-ui/recorder";

import "./realisateur.css";

type Scene = { n?: number; from?: number; dur?: number; visual?: string; voice?: string; caption?: string; broll?: string };
type Fiche = {
  title?: string; platform?: string; aspect?: string; durationSec?: number; goal?: string; audience?: string;
  hypothesis?: string[]; hook?: string; scenes?: Scene[];
  look?: { pick?: string; name?: string; why?: string };
  captions?: { style?: string; position?: string; note?: string };
  music?: { genre?: string; bpm?: number; placement?: string; source?: string };
  brollQueries?: string[]; hashtags?: string[]; coverPrompt?: string;
};
type ReviewCheck = { check?: string; status?: string; note?: string };
type Review = { checks?: ReviewCheck[]; missingForHuman?: string[]; verdict?: string };
type Realisation = { id: string; title: string; look: string; brief: string; at: number; fiche: Fiche };
type Result = {
  fiche: Fiche; filmHtml: string | null; filmReady: boolean; review: Review | null;
  model?: string; look?: { name: string } | null;
  linkRead?: { platform: string; title: string; whatCouldNotRead: string[] } | null;
};

const EXAMPLES = [
  "reel 20 ثانية لكافي ديالي — خاص نبيع l'espresso الجديد، audience 18-35",
  "حول هاد الرابط لفيلم باش نسيفط للبيلان ديالي (الصقه فالحقل اللي تحت)",
  "إعلان 15 ثانية لخدمة تركيب كاميرات + WhatsApp CTA — دارجة، 9:16",
];
const LEARN_KEY = "zin-realisations";
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const cleanText = (value: unknown) => String(value ?? "").trim();

function loadLearnings(): Realisation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LEARN_KEY);
    const list = raw ? (JSON.parse(raw) as Realisation[]) : [];
    return Array.isArray(list) ? list.slice(0, 6) : [];
  } catch { return []; }
}
function saveLearnings(list: Realisation[]) {
  try { window.localStorage.setItem(LEARN_KEY, JSON.stringify(list.slice(0, 6))); } catch { /* full — drop silently */ }
}

export function RealisateurClient() {
  const [idea, setIdea] = useState("");
  const [link, setLink] = useState("");
  const [pdfText, setPdfText] = useState("");
  const [pdfName, setPdfName] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [phaseState, setPhaseState] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [toast, setToast] = useState("");
  const [learnings, setLearnings] = useState<Realisation[]>([]);
  const [coverUrl, setCoverUrl] = useState("");
  const [coverBusy, setCoverBusy] = useState(false);
  const [rec, setRec] = useState<{ token: string; seconds: number; phase: "loading" | "recording" | "done" | "error"; width: number; height: number; blob?: Blob; url?: string; mime?: string; error?: string } | null>(null);
  const [recFormat, setRecFormat] = useState<RecordFormat>("9:16");
  const [recSeconds, setRecSeconds] = useState<number>(10);
  const fileRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setLearnings(loadLearnings()); }, []);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 5200);
  }, []);

  /* ── رفع PDF/ملف نصي واستخراج النص فالمتصفح ── */
  async function onPickFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPdfBusy(true);
    try {
      const prepared = await prepareFile(file);
      if (prepared.meta.kind !== "file") {
        showToast("الصور خاصهم يتحطو فالـ chat — هنا كُل شي PDF/نص.");
        return;
      }
      setPdfText(prepared.data);
      setPdfName(file.name);
      showToast(`📄 ${file.name} — النص تقرى (${prepared.meta.chars ?? "؟"} حرف).`);
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : "ما قدرناش نقراو الملف.");
    } finally {
      setPdfBusy(false);
    }
  }

  /* ── التشغيل: سطر NDJSON بحال مرحلة بمرحلة ── */
  async function run() {
    if (phase === "running") return;
    if (!idea.trim() && !link.trim() && !pdfText) {
      showToast("عطي Zin يلا فكرة، رابط، ولا PDF — واحد منهم على الأقل.");
      return;
    }
    setPhase("running");
    setError("");
    setResult(null);
    setCoverUrl("");
    setRec(null);
    setPhaseState({ 1: "active" });
    const learningsPayload = learnings.slice(0, 3).map((item) => ({ title: item.title, look: item.look, brief: item.brief }));
    let failure = "";
    try {
      const response = await fetch("/api/realisateur", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idea, link, pdfText, learnings: learningsPayload }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        failure = data.error ?? (response.status === 401 ? "سجّل الدخول أولاً." : response.status === 402 ? "نفذت الحصة — عاود من بعد." : `Zin Réalisateur فشل (${response.status})`);
      } else if (!response.body) {
        failure = "ما فتحش السترييم — عاود حاول.";
      } else {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let doneResult: Result | null = null;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            let event: Record<string, unknown>;
            try { event = JSON.parse(line.slice(5).trim()) as Record<string, unknown>; } catch { continue; }
            if (event.type === "phase") {
              const n = Number(event.phase) || 1;
              setPhaseState((prev) => ({ ...Object.fromEntries(Object.keys(prev).map((k) => [k, k === String(n) ? "active" : "done"])), [n]: "active" }));
            } else if (event.type === "result") {
              doneResult = {
                fiche: (event.fiche ?? {}) as Fiche,
                filmHtml: typeof event.filmHtml === "string" ? event.filmHtml : null,
                filmReady: Boolean(event.filmReady),
                review: (event.review ?? null) as Review | null,
                model: typeof event.model === "string" ? event.model : undefined,
                look: (event.look ?? null) as Result["look"],
                linkRead: (event.linkRead ?? null) as Result["linkRead"],
              };
              setPhaseState({ 1: "done", 2: "done", 3: "done", 4: "done" });
            } else if (event.type === "error") {
              failure = String(event.message ?? "فشل غير معروف");
            }
          }
        }
        if (doneResult) {
          setResult(doneResult);
          setPhase("done");
          /* التعلم: الـ réalisations ديالك كيدخلو كأمثلة فالجايات */
          const fiche = doneResult.fiche;
          const entry: Realisation = {
            id: uid(),
            title: cleanText(fiche.title).slice(0, 90) || "réalisation بلا عنوان",
            look: cleanText(doneResult.look?.name ?? fiche.look?.name).slice(0, 60),
            brief: cleanText(idea || link || pdfName).slice(0, 90),
            at: Date.now(),
            fiche,
          };
          setLearnings((prev) => {
            const next = [entry, ...prev].slice(0, 6);
            saveLearnings(next);
            return next;
          });
          const hint = doneResult.filmHtml ? videoHint(doneResult.filmHtml) : null;
          if (hint) { setRecFormat(hint.format); setRecSeconds(hint.seconds); }
          return;
        }
      }
    } catch {
      failure = "انقطع الاتصال بـ Zin Réalisateur — عاود حاول.";
    }
    setError(failure || "فشل غير معروف");
    setPhaseState({});
    setPhase("idle");
  }

  /* ── cover بـ /api/router/media ── */
  async function generateCover() {
    const prompt = result?.fiche.coverPrompt;
    if (!prompt || coverBusy) return;
    setCoverBusy(true);
    try {
      const response = await fetch("/api/router/media", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "image", prompt, ratio: result?.fiche.aspect === "16:9" ? "16:9" : "9:16" }),
      });
      const data = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        showToast(data.error ?? "الصورة ما طلعتش — عاود من بعد.");
        return;
      }
      setCoverUrl(data.url);
    } catch {
      showToast("انقطع الاتصال — الصورة ما طلعتش.");
    } finally {
      setCoverBusy(false);
    }
  }

  /* ── 🎥 سجل الفيلم كـ MP4/WebM من داخل الiframe ── */
  const filmHtml = result?.filmHtml ?? "";
  const filmRecordable = useMemo(() => Boolean(filmHtml && looksRecordable(filmHtml)), [filmHtml]);
  const startRecording = useCallback(() => {
    if (rec?.phase === "loading" || rec?.phase === "recording") return;
    const size = recordSize(recFormat, false);
    setRec({ token: uid(), seconds: recSeconds, width: size.width, height: size.height, phase: "loading" });
  }, [rec?.phase, recFormat, recSeconds]);
  const recToken = rec?.phase === "loading" || rec?.phase === "recording" ? rec.token : undefined;
  const recDoc = useMemo(() => (recToken && rec ? withRecorder(filmHtml, recToken, rec.seconds) : ""), [filmHtml, recToken, rec]);
  useEffect(() => {
    if (!recToken) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as RecordMessage | null;
      if (!data || data.type !== "ohf-rec" || data.token !== recToken) return;
      if (data.phase === "started") setRec((current) => (current?.token === recToken ? { ...current, phase: "recording" } : current));
      else if (data.phase === "done" && data.blob instanceof Blob) {
        const url = URL.createObjectURL(data.blob);
        setRec((current) => (current?.token === recToken ? { ...current, phase: "done", blob: data.blob, url, mime: data.mime } : current));
      } else if (data.phase === "error") {
        const why = recordErrorText(data.reason, data.message);
        setRec((current) => (current?.token === recToken ? { ...current, phase: "error", error: why.text } : current));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [recToken]);

  function copy(text: string, what: string) {
    void navigator.clipboard?.writeText(text).then(() => showToast(`${what} تنسخ — الصقه فين بغيتي.`)).catch(() => undefined);
  }
  function download(filename: string, content: string, type = "text/html") {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  function removeLearning(id: string) {
    setLearnings((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLearnings(next);
      return next;
    });
  }

  const fiche = result?.fiche;
  const overallOk = (result?.review?.verdict ?? "") === "prêt";
  const hashtagLine = (fiche?.hashtags ?? []).join(" ");
  const packDescription = [cleanText(fiche?.hook).replace(/[«»]/g, ""), "", `${cleanText(fiche?.title)}`, "", hashtagLine].filter((line) => line !== undefined).join("\n").trim();
  const brollLink = (q: string) => `/stock?q=${encodeURIComponent(q)}`;

  return (
    <div className="rea-wrap">
      <div className="rea-inner">
        <p className="rea-kicker">وكيل الفيديو الواحد · Zin Réalisateur</p>
        <h1 className="rea-h1">عطيه <em>الفكرة</em>… غ يرجعها <em>فيلماً كاملاً</em>.</h1>
        <p className="rea-lead">فكرة · prompt · رابط فيديو (YouTube/TikTok/Vimeo) · PDF — Zin كيحلل المصدر، كيختار الـ look من الـ 157 ديال الاستوديو، كيبني <b>الفيلم كامل</b> (hook ← pack publication) وكيعلم من réalisations السابقة ديالك.</p>

        <div className="rea-grid">
          {/* ── العمود الداخل: الفورم / الطور / النتيجة ── */}
          <div>
            {phase !== "done" && (
              <div className="rea-card">
                <label className="rea-label" htmlFor="rea-idea">الفكرة أو الـ prompt</label>
                <textarea id="rea-idea" className="rea-brief" rows={4} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="مثال: reel 20 ثانية لكافي ديالي فسيدي معروف — l'espresso الجديد نبيعه لمهنيين القهوة" disabled={phase === "running"} />
                <div className="rea-linkrow">
                  <input className="rea-link" type="url" inputMode="url" placeholder="🔗 رابط فيديو — YouTube / TikTok / Vimeo / soundcloud…" value={link} onChange={(e) => setLink(e.target.value)} disabled={phase === "running"} aria-label="رابط فيديو" />
                  <button type="button" className="rea-chipbtn" onClick={() => fileRef.current?.click()} disabled={phase === "running" || pdfBusy}>
                    {pdfBusy ? "… كنقري الملف" : "📄 PDF / نص"}
                  </button>
                  <input ref={fileRef} type="file" accept=".pdf,text/*,.md,.txt,.csv,.json" hidden onChange={(e) => void onPickFile(e)} />
                </div>
                {pdfName && (
                  <div className="rea-filechip">📄 {pdfName}<button type="button" onClick={() => { setPdfText(""); setPdfName(""); }} aria-label="حيد الملف">✕</button></div>
                )}
                <div className="rea-examples">
                  {EXAMPLES.map((example) => (
                    <button key={example} type="button" className="rea-example" onClick={() => setIdea(example)} disabled={phase === "running"}>{example}</button>
                  ))}
                </div>
                <button type="button" className="rea-cta" onClick={() => void run()} disabled={phase === "running"}>
                  {phase === "running" ? "🎬 Zin كيخدم…" : "🎬 خرج ليا الفيلم"}
                </button>
                <p className="rea-note">1 message من الحصة — refund كامل إلا ما خرجش شي حاجة. الصوت والتصوير الحقيقي يبقيان بيدك (Zin كيقولها لك بالأبيض والأسود).</p>
                {toast && <p className="rea-toast" role="status">{toast}</p>}
                {error && <p className="rea-toast" role="alert" style={{ color: "#ffb1a8" }}>⚠️ {error}</p>}
              </div>
            )}

            {phase === "running" && (
              <div className="rea-phases" aria-live="polite">
                {[
                  { n: 1, label: "🔍 نقرأ المصدر (metadata + captions إلا كانت YouTube)" },
                  { n: 2, label: "🧠 كيتسوى الـ look من الـ 157 + الفiche production" },
                  { n: 3, label: "🎬 كيبني الفيلم على canvas — جاهز للتصجيل" },
                  { n: 4, label: "✅ مراجعة ذاتية + لي باقي يدوي" },
                ].map((step) => (
                  <div key={step.n} className="rea-phase" data-state={phaseState[step.n] === "done" ? "done" : phaseState[step.n] === "active" ? "active" : "pending"}>
                    <span className="rea-phase-dot" /><span>{step.label}</span>
                  </div>
                ))}
              </div>
            )}

            {phase === "done" && result && fiche && (
              <div className="rea-result">
                <div className="rea-banner">
                  <h2>✅ "{cleanText(fiche.title) || "الفيلم جاهز"}"</h2>
                  <p>
                    <b>{cleanText(result.look?.name ?? fiche.look?.name ?? "look ديال الاستوديو")}</b>
                    {fiche.platform ? <> · منصة: <b>{fiche.platform}</b></> : null}
                    {fiche.durationSec ? <> · <b>{fiche.durationSec}s</b></> : null}
                    {result.model ? <> · بـ {result.model}</> : null}
                    {result.linkRead?.whatCouldNotRead?.length ? <> · <span style={{ color: "#ffd97a" }}>قرا ما قراش: {result.linkRead.whatCouldNotRead.join("؛ ")}</span></> : null}
                  </p>
                </div>

                {/* ── الفيلم ── */}
                <div className="rea-filmgrid">
                  <div className="rea-filmbox">
                    {rec?.phase === "done" ? (
                      <>
                        <video className="rea-filmframe" src={rec.url} controls playsInline style={{ background: "#000" }} />
                        <a className="rea-download" href={rec.url} download={`zin-realisateur.${rec.mime === "video/mp4" ? "mp4" : "webm"}`}>⬇ حمل الفيديو ({rec.mime === "video/mp4" ? "MP4" : "WebM"})</a>
                        <button type="button" className="rea-recbtn rea-recbtn--ghost" onClick={() => setRec(null)}>رجع للمعاينة</button>
                      </>
                    ) : rec ? (
                      <>
                        <div className="rea-filmframe" style={{ maxWidth: 300 }}>
                          <iframe title="زين ريكورد" srcDoc={recDoc} sandbox="allow-scripts" />
                        </div>
                        <p className="rea-recnote">{rec.phase === "loading" ? "كيشعل المسجل…" : `كيسجل — ${rec.seconds}s بلا تدخل من عندك…`}</p>
                      </>
                    ) : (
                      <>
                        <div className="rea-filmframe">
                          {filmHtml ? <iframe title="الفيلم" srcDoc={filmHtml} sandbox="allow-scripts" /> : <div style={{ display: "grid", placeItems: "center", height: "100%", color: "#71717c", fontSize: 13, padding: 20, textAlign: "center" }}>الفيلم ما خرجش — الفiche والـ pack كاملين لتحت.</div>}
                        </div>
                        {filmHtml && filmRecordable && (
                          <div className="rea-recbar">
                            <select className="rea-chipbtn" value={recFormat} onChange={(e) => setRecFormat(e.target.value as RecordFormat)} aria-label="الشكل">
                              {RECORD_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                            </select>
                            <select className="rea-chipbtn" value={recSeconds} onChange={(e) => setRecSeconds(Number(e.target.value))} aria-label="الثواني">
                              {RECORD_SECONDS.map((s) => <option key={s} value={s}>{s}s</option>)}
                            </select>
                            <button type="button" className="rea-recbtn" onClick={startRecording}>🎥 سجل الفيديو</button>
                          </div>
                        )}
                        <div className="rea-recbar">
                          {filmHtml && <button type="button" className="rea-recbtn rea-recbtn--ghost" onClick={() => download("zin-realisateur.html", filmHtml)}>⬇ HTML</button>}
                          {filmHtml && <button type="button" className="rea-recbtn rea-recbtn--ghost" onClick={() => window.open(URL.createObjectURL(new Blob([filmHtml], { type: "text/html" })), "_blank", "noopener")}>↗ فتح</button>}
                          <button type="button" className="rea-recbtn rea-recbtn--ghost" onClick={() => { setPhase("idle"); setResult(null); }}>بدأ من جديد</button>
                        </div>
                        <p className="rea-recnote">🎥 فChrome/Edge: التسجيل كيخرج MP4؛ غير ذلك WebM — صيفطو للمحرر ديال /montage#editeur أو حطو مباشرة فالريلز.</p>
                      </>
                    )}
                  </div>

                  {/* ── الـ hook + المشاهد ── */}
                  <div>
                    <div className="rea-hook"><span>الـ hook — الثانيتين اللولين</span><p>{cleanText(fiche.hook) || "—"}</p></div>
                    {Array.isArray(fiche.scenes) && fiche.scenes.length > 0 && (
                      <div className="rea-table" style={{ marginTop: 10 }}>
                        {fiche.scenes.map((scene, index) => (
                          <div key={index} className="rea-scene">
                            <div className="rea-scene-n">{scene.n ?? index + 1}</div>
                            <div>
                              <div className="rea-scene-meta">من {scene.from ?? "؟"}s · +{scene.dur ?? "؟"}s{scene.broll ? " · b-roll: " : ""}{scene.broll && <span className="rea-broll"><a href={brollLink(cleanText(scene.broll))}>🔎 {cleanText(scene.broll)}</a></span>}</div>
                              <div><b>صورة:</b> {cleanText(scene.visual)}</div>
                              <div><b>صوت:</b> {cleanText(scene.voice) || "silent"}</div>
                              <div className="rea-cap"><b>caption:</b> {cleanText(scene.caption)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="rea-table" style={{ marginTop: 10 }}>
                      <div className="rea-scene">
                        <div className="rea-scene-n">🎵</div>
                        <div>
                          <div><b>الموسيقى:</b> {cleanText(fiche.music?.genre)}{fiche.music?.bpm ? ` · ~${fiche.music.bpm} BPM` : ""}</div>
                          <div><b>التوزيع:</b> {cleanText(fiche.music?.placement)}</div>
                          <div><b>المصدر:</b> {cleanText(fiche.music?.source)}</div>
                        </div>
                      </div>
                      <div className="rea-scene">
                        <div className="rea-scene-n">CC</div>
                        <div>
                          <div><b>الـ captions:</b> {cleanText(fiche.captions?.style)} — {cleanText(fiche.captions?.position)}</div>
                          <div>{cleanText(fiche.captions?.note)}</div>
                        </div>
                      </div>
                      {Array.isArray(fiche.brollQueries) && fiche.brollQueries.length > 0 && (
                        <div className="rea-scene">
                          <div className="rea-scene-n">🎞️</div>
                          <div>
                            <b>b-roll من مكتبة المجانية:</b>{" "}
                            {fiche.brollQueries.map((query, index) => (
                              <a key={index} className="rea-broll" style={{ marginInlineStart: 0 }} href={brollLink(cleanText(query))}>🔎 {cleanText(query)} </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── الـ pack ── */}
                <div className="rea-card">
                  <label className="rea-label">📦 الـ pack — جاهز للنشر</label>
                  <div className="rea-pack">
                    <div className="rea-packrow"><span>العنوان</span><p>{cleanText(fiche.title)}</p><button type="button" className="rea-copy" onClick={() => copy(cleanText(fiche.title), "العنوان")}>📋 نسخ</button></div>
                    <div className="rea-packrow"><span>الوصف</span><p style={{ whiteSpace: "pre-wrap" }}>{packDescription}</p><button type="button" className="rea-copy" onClick={() => copy(packDescription, "الوصف")}>📋 نسخ</button></div>
                    <div className="rea-packrow"><span>الهاشتاقات</span><p>{hashtagLine}</p><button type="button" className="rea-copy" onClick={() => copy(hashtagLine, "الهاشتاقات")}>📋 نسخ</button></div>
                  </div>
                  <div className="rea-recbar" style={{ marginTop: 10 }}>
                    <button type="button" className="rea-recbtn" onClick={() => download("zin-realisateur-pack.json", JSON.stringify({ fiche, review: result.review }, null, 2), "application/json")}>⬇ Pack JSON</button>
                    <button type="button" className="rea-recbtn rea-recbtn--ghost" onClick={() => void generateCover()} disabled={coverBusy}>{coverBusy ? "… غ يرسم الـ cover" : "🎨 غ jeneri الـ cover"}</button>
                    <Link className="rea-recbtn rea-recbtn--ghost" href="/montage#editeur" style={{ textDecoration: "none" }}>🎞️ كمّل فالمونتاج الحقيقي</Link>
                  </div>
                  {coverUrl && <img className="rea-coverimg" src={coverUrl} alt="Cover مقترحة من Zin" loading="lazy" />}
                </div>

                {/* ── المراجعة + بكل صراحة ── */}
                <div className="rea-card">
                  <label className="rea-label">✅ مراجعة Zin + الصراحة كاملة</label>
                  <div className="rea-review">
                    {(result.review?.checks ?? []).map((check, index) => (
                      <div key={index} className="rea-check">
                        <span>{check.status === "ok" ? "✔" : check.status === "warn" ? "⚠️" : "✘"}</span>
                        <b>{cleanText(check.check)}</b>
                        <span>{cleanText(check.note)}</span>
                      </div>
                    ))}
                  </div>
                  {(result.review?.verdict || overallOk) && <span className="rea-verdict">{cleanText(result.review?.verdict ?? "prêt")}</span>}
                  <div className="rea-warnbox" style={{ marginTop: 12 }}>
                    <b>شنو خاصك تكمل بيدك</b>
                    <ul>
                      {(result.review?.missingForHuman && result.review.missingForHuman.length ? result.review.missingForHuman : ["الصوت والتصوير الحقيقي ديال المنتوج", "اختيار موسيقى royalty-free بالـ BPM المقترح"]).map((item, index) => (
                        <li key={index}>{cleanText(item)}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── العمود الأيمن: كيف يخدم + الأدوات + التعلم ── */}
          <aside>
            <div className="rea-card">
              <label className="rea-label">كيفاش كيخدم — 4 خطوات</label>
              <div className="rea-steps">
                <div className="rea-step"><div className="rea-step-num">1</div><div><b>🔍 يقرا المصدر</b><span>رابط الفيديو: oEmbed + OG tags + captions ديال YouTube إلا كانت متاحة. ما كيحمّلش ولا ملي ثانية من الفيديو — ميتاداتا برك.</span></div></div>
                <div className="rea-step"><div className="rea-step-num">2</div><div><b>🧠 يختار الـ look ويبني الـ fiche</b><span>من الـ 157 style ديال الاستوديو كيختار واحد فيه الـ DNA (الـ hook، المشاهد بالثواني، الـ captions، الموسيقى، الـ cover).</span></div></div>
                <div className="rea-step"><div className="rea-step-num">3</div><div><b>🎬 يبني الفيلم كامل</b><span>HTML on canvas — نفس محرك Film mode ديال الـ chat. يتعرض هنا حي، ويتصجل بـ 🎥 كـ MP4 على الجهاز ديالك (FFmpeg محلي — Zin ما كيشوفش شي حاجة).</span></div></div>
                <div className="rea-step"><div className="rea-step-num">4</div><div><b>✅ يراجع ويعطيك الـ pack</b><span>مراجعة 6 نقاط + العنوان/الوصف/الهاشتاقات/الـ cover — جاهز للصقه فالريلز. بكل صراحة: الصوت والتصوير الحقيقي عندك.</span></div></div>
              </div>
              <div className="rea-honest"><b>بكل صراحة:</b> Zin Réalisateur ماشي ساحر. ما كيشوفش الفيديو ديالك ولا كيسمعو — كيقرا الميتاداتا والوصف والـ captions برك، وكيخلي التصوير/الصوت الحقيقي ليديك. ما كانش captions فـ YouTube → غادي يقولكها.</div>
              <div className="rea-tools">
                <Link href="/montage#editeur">🎞️ المونتاج الحقيقي</Link>
                <Link href="/motion">✨ Textes animés</Link>
                <Link href="/stock">🎞️ Plans libres</Link>
                <Link href="/films">🎬 157 styles</Link>
                <Link href="/copilot">🤖 Zin Copilot</Link>
              </div>
            </div>

            {learnings.length > 0 && (
              <div className="rea-card rea-learn">
                <p className="rea-learn-title">📚 Realizations ديالك — Zin كيتعلم منهوم</p>
                <div className="rea-learn-row">
                  {learnings.map((item) => (
                    <div key={item.id} className="rea-learn-item">
                      <b>{item.title}</b>
                      {item.look && <div>الـ look: {item.look}</div>}
                      <div>{new Date(item.at).toLocaleDateString("fr-FR")}</div>
                      <button type="button" onClick={() => removeLearning(item.id)}>🗑 مسح</button>
                    </div>
                  ))}
                </div>
                <p className="rea-note" style={{ marginTop: 6 }}>التعلم = أمثلة ديال آخر 6 فيديوهات ديالك كيدخلوا فالپطرومتة — ماشي fine-tuning ديال الموديل، وتقدر تمسحهم فأي وقت.</p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
