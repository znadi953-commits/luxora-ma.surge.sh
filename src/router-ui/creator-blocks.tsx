"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { deliverToMontage, sendClipToMontage } from "@/montage/inbox";
import { withStorageShim } from "@/router/storage-shim";

import { repairFilm } from "./film-runtime";
import {
  MAKE_RECORDABLE,
  RECORD_FORMATS,
  RECORD_SECONDS,
  drawingScore,
  looksRecordable,
  recordErrorText,
  recordSize,
  richerAsk,
  videoHint,
  withRecorder,
  type RecordFormat,
  type RecordMessage,
} from "./recorder";
import { auditSiteComplet, checkOwner, completenessFixRequest, observationFixRequest, phoneFixRequest, siteMap, stockPhotos, swapPhotos, variantRequest, withNavScrollFix, withPhoneChecker, type PhoneIssue } from "./site-tools";
import { addSiteSection, applySiteTexts, detectAccent, listSiteImages, replaceSiteImage, siteTexts, swapAccent, type SectionKind } from "./site-visual-editor";

/* What the chat makes, rendered in place of the model's fenced blocks:
   ```html   → SiteBlock: live sandboxed preview, code, download, publish
   ```image  → MediaBlock: generated with the studio's free image models
   ```video  → MediaBlock: generated with the free video model
   (the model is told to answer this way in src/router/creator.ts). */

export type MediaKind = "image" | "video";
export type MediaResult = { url?: string; error?: string; model?: string; ms?: number; hd?: boolean };

const RATIOS: Record<MediaKind, string[]> = {
  image: ["1:1", "16:9", "9:16", "4:3", "3:4"],
  video: ["16:9", "9:16", "1:1"],
};

/** Nearest supported aspect ratio for whatever the model wrote ("2:3" → "3:4"). */
function nearestRatio(kind: MediaKind, w: number, h: number): string {
  const options = RATIOS[kind];
  if (!(w > 0 && h > 0)) return options[0];
  const target = Math.log(w / h);
  let best = options[0];
  let distance = Infinity;
  for (const option of options) {
    const [a, b] = option.split(":").map(Number);
    const d = Math.abs(Math.log(a / b) - target);
    if (d < distance) {
      distance = d;
      best = option;
    }
  }
  return best;
}

export function parseMediaBlock(code: string, kind: MediaKind): { ratio: string; prompt: string } {
  let size: [number, number] | null = null;
  const rest: string[] = [];
  for (const line of code.split("\n")) {
    const match = /^\s*(?:ratio|aspect(?:[\s_-]?ratio)?|ar|format)\s*[:=]\s*(\d{1,2})\s*[:x/]\s*(\d{1,2})\b.*$/i.exec(line);
    if (match && !size) {
      size = [Number(match[1]), Number(match[2])];
      continue;
    }
    rest.push(line);
  }
  let prompt = rest
    .join(" ")
    .replace(/^\s*prompt\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const inline = /--ar\s+(\d{1,2}):(\d{1,2})/i.exec(prompt);
  if (inline) {
    size ??= [Number(inline[1]), Number(inline[2])];
    prompt = prompt.replace(inline[0], "").trim();
  }
  return { ratio: size ? nearestRatio(kind, size[0], size[1]) : RATIOS[kind][0], prompt };
}

/* ── generation jobs ──────────────────────────────────────────────────────
   Module-level so a job survives re-renders and switching chats, and runs
   one at a time per backend: the keyless image service allows one picture
   every ~45 s, and the GPU models share one daily quota. */

type Job = { hd: boolean; startedAt: number | null; promise: Promise<MediaResult> };
const jobs = new Map<string, Job>();
const lines: Record<"fast" | "gpu", Promise<unknown>> = { fast: Promise.resolve(), gpu: Promise.resolve() };

async function requestMedia(kind: MediaKind, prompt: string, ratio: string, hd: boolean): Promise<MediaResult> {
  try {
    const response = await fetch("/api/router/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, prompt, ratio, hd }),
    });
    if (response.status === 401) return { error: "Your session ended — open the studio and sign in again.", hd };
    const data = (await response.json().catch(() => null)) as (MediaResult & { error?: string }) | null;
    if (response.ok && data?.url) return { url: data.url, model: data.model, ms: data.ms, hd };
    if (response.status === 504) return { error: "This took too long — try again.", hd };
    return { error: data?.error ?? `Generation failed (${response.status})`, hd };
  } catch {
    return { error: "Lost the connection — try again.", hd };
  }
}

function startJob(key: string, kind: MediaKind, prompt: string, ratio: string, hd: boolean, onResult: (result: MediaResult) => void) {
  const job: Job = { hd, startedAt: null, promise: Promise.resolve({}) };
  const line = kind === "video" || hd ? "gpu" : "fast";
  const run = () => {
    job.startedAt = Date.now();
    return requestMedia(kind, prompt, ratio, hd);
  };
  job.promise = lines[line].then(run, run);
  lines[line] = job.promise.catch(() => undefined);
  jobs.set(key, job);
  void job.promise.then((result) => {
    jobs.delete(key);
    onResult(result);
  });
}

function download(url: string, name: string) {
  const link = document.createElement("a");
  if (url.startsWith("/")) {
    link.href = url;
    link.download = name;
  } else {
    // Vercel Blob answers ?download=1 as an attachment
    link.href = `${url}${url.includes("?") ? "&" : "?"}download=1`;
    link.rel = "noopener";
  }
  document.body.append(link);
  link.click();
  link.remove();
}

function Spinner() {
  return <span className="rt-spin" aria-hidden />;
}

export function MediaBlock({
  kind,
  code,
  closed,
  jobKey,
  result,
  onResult,
}: {
  kind: MediaKind;
  code: string;
  closed: boolean;
  jobKey: string;
  result?: MediaResult;
  onResult: (result: MediaResult) => void;
}) {
  const { ratio, prompt } = useMemo(() => parseMediaBlock(code, kind), [code, kind]);
  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);
  const job = jobs.get(jobKey);

  const start = useCallback(
    (hd: boolean) => {
      if (jobs.has(jobKey) || !prompt) return;
      startJob(jobKey, kind, prompt, ratio, hd, onResult);
      setTick((n) => n + 1);
    },
    [jobKey, kind, prompt, ratio, onResult],
  );

  /* Starts by itself once the block is complete. */
  useEffect(() => {
    if (closed && !result && prompt && !jobs.has(jobKey)) start(false);
  }, [closed, result, prompt, jobKey, start]);

  /* Elapsed-time ticker while a job runs. */
  useEffect(() => {
    if (!job) return;
    let alive = true;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    void job.promise.finally(() => {
      if (alive) setTick((n) => n + 1);
    });
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [job]);

  const label = kind === "video" ? "🎬 Video" : "🖼️ Image";
  const busy = Boolean(job);
  const elapsed = job?.startedAt ? Math.max(0, Math.round((Date.now() - job.startedAt) / 1000)) : 0;
  const hint =
    kind === "video"
      ? job?.hd
        ? "With sound usually takes 1 – 3 min (LTX-2 on the free GPU)."
        : "A short clip usually takes 30 s – 2 min."
      : job?.hd
        ? "HD usually takes 15 – 60 s."
        : "Usually 10 – 50 s (the free service makes one picture at a time).";
  const extension = result?.url?.split("?")[0].split(".").pop() ?? (kind === "video" ? "mp4" : "jpg");

  let stage;
  if (!closed) {
    stage = (
      <div className="rt-media-wait">
        <Spinner /> Writing the prompt…
      </div>
    );
  } else if (busy) {
    stage = (
      <div className="rt-media-wait">
        <Spinner />
        <b>{job?.startedAt ? `Generating${job.hd ? (kind === "video" ? " with sound" : " HD") : ""}… ${elapsed}s` : "Waiting for the previous one…"}</b>
        <small>{hint}</small>
      </div>
    );
  } else if (result?.url) {
    stage =
      kind === "video" ? (
        <video src={result.url} controls autoPlay muted loop playsInline />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={result.url} alt={prompt} loading="lazy" />
      );
  } else if (result?.error) {
    stage = <div className="rt-media-wait rt-media-err">⚠ {result.error}</div>;
  } else {
    stage = (
      <div className="rt-media-wait">
        <Spinner /> Starting…
      </div>
    );
  }

  return (
    <div className="rt-media" data-kind={kind} data-shape={ratio === "1:1" ? "square" : ratio === "9:16" || ratio === "3:4" ? "portrait" : "landscape"}>
      <div className="rt-media-head">
        <span>
          {label} · {ratio}
          {result?.hd && result.url && !busy ? (kind === "video" ? " · 🔊" : " · HD") : ""}
        </span>
        {result?.url && !busy && result.model ? (
          <span className="rt-faint">
            {result.model}
            {result.ms ? ` · ${Math.round(result.ms / 1000)}s` : ""}
          </span>
        ) : null}
      </div>
      <div className="rt-media-stage" style={{ aspectRatio: ratio.replace(":", " / ") }} data-ready={Boolean(result?.url && !busy)}>
        {stage}
      </div>
      {closed ? (
        <div className="rt-media-actions">
          {result?.url && !busy ? (
            <>
              <a className="rt-btn rt-btn--sm" href={result.url} target="_blank" rel="noreferrer noopener">
                Open ↗
              </a>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => download(result.url!, `${kind}-${Date.now()}.${extension}`)}>
                ⬇ Download
              </button>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(Boolean(result.hd))}>
                🔁 Again
              </button>
              {kind === "image" && !result.hd ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(true)} title="FLUX on Hugging Face — sharper, uses the daily GPU quota">
                  ✨ HD
                </button>
              ) : null}
              {kind === "video" && !result.hd ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(true)} title="LTX-2 on Hugging Face — the clip comes with its own sound; uses about 1–2 min of the daily GPU time">
                  🔊 With sound
                </button>
              ) : null}
            </>
          ) : null}
          {result?.error && !busy ? (
            <>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => start(Boolean(result.hd))}>
                Retry
              </button>
              {kind === "image" ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(!result.hd)}>
                  {result.hd ? "Try the normal model" : "✨ Try HD instead"}
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => start(!result.hd)}>
                  {result.hd ? "Try without sound (Wan)" : "🔊 Try with sound (LTX-2)"}
                </button>
              )}
            </>
          ) : null}
          <button
            type="button"
            className="rt-btn rt-btn--ghost rt-btn--sm"
            onClick={() => {
              void navigator.clipboard?.writeText(prompt).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              });
            }}
          >
            {copied ? "Copied" : "Copy prompt"}
          </button>
        </div>
      ) : null}
      <details className="rt-media-prompt">
        <summary>Prompt</summary>
        <p>{prompt || "…"}</p>
      </details>
    </div>
  );
}

/* ── sites and apps ── */

const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads";

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .slice(0, 40) || "site"
  );
}

/* ── Photos garanties dans les sites générés (contrôle déterministe, pas un espoir
   laissé au modèle) : picsum.photos est injoignable depuis trop de réseaux et les
   modèles y reviennent par habitude, et certains livrent un site sans aucune photo.
   Avant l'affichage : 1) toute URL picsum est remplacée par une photo Unsplash
   vérifiée du thème détecté ; 2) s'il reste moins de 5 photos Unsplash, une galerie
   du thème est ajoutée avant </body>. Les 24 ID ci-dessous ont été appelés un à un
   (HTTP 200, CDN images.unsplash.com) le 2026-11-14. ── */
const SITE_PHOTOS: Record<string, string[]> = {
  cafe: ["photo-1509042239860-f550ce710b93", "photo-1442512595331-e89e73853f31", "photo-1495474472287-4d71bcdd2085", "photo-1554118811-1e0d58224f24", "photo-1501339847302-ac426a4a7cbb", "photo-1445116572660-236099ec97a0"],
  food: ["photo-1504674900247-0877df9cc836", "photo-1512621776951-a57141f2eefd"],
  business: ["photo-1497366216548-37526070297c", "photo-1522071820081-009f0129c71c", "photo-1498050108023-c5249f4df085", "photo-1519389950473-47ba0277781c"],
  riad: ["photo-1566073771259-6a8506099945", "photo-1582719508461-905c673771fd", "photo-1571896349842-33c89424de2d", "photo-1520250497591-112f2f40a3f4", "photo-1590490360182-c33d57733427", "photo-1611892440504-42a792e24d32", "photo-1544161515-4ab6ce6db874", "photo-1540555700478-4be289fbecef", "photo-1414235077428-338989a2e8c0", "photo-1539020140153-e479b8c22e70"],
  productivite: ["photo-1497032628192-86f99bcd76bc", "photo-1486312338219-ce68d2c6f44d", "photo-1519389950473-47ba0277781c", "photo-1499750310107-5fef28a66643", "photo-1454165804606-c3d57bc86b40", "photo-1484480974693-6ca0a78fb36b"],
  nature: ["photo-1441974231531-c6227db76b6e", "photo-1470071459604-3b5ec3a7fe05", "photo-1488646953014-85cb44e25828", "photo-1503220317375-aaad61436b1b"],
  fashion: ["photo-1483985988355-763728e1935b", "photo-1445205170230-053b83016050"],
  sport: ["photo-1534438327276-14e5300c3a48", "photo-1571019613454-1cb2f99b2d8b"],
  immo: ["photo-1567016432779-094069958ea5", "photo-1600585154340-be6161a56a0c"],
  beauty: ["photo-1560066984-138dadb4c035", "photo-1522337660859-02fbefca4702"],
  fourniture: ["photo-1724582586529-62622e50c0b3", "photo-1600121848594-d8644e57abab", "photo-1602872029708-84d970d3382b", "photo-1634712282287-14ed57b9cc89", "photo-1599696848652-f0ff23bc911f", "photo-1606744824163-985d376605aa", "photo-1630585308572-f53438fc684f", "photo-1616137422495-1e9e46e2aa77"],
};
const PHOTO_THEMES: [RegExp, string][] = [
  [/riad|h[ôo]tel|resort|auberge|hébergement|spa|hammam|marrakech|مراكش|رياض|فندق|نزل/i, "riad"],
  [/meuble|mobilier|ameublement|furniture|canap[ée]|sofa|fauteuil|menuisier|ébéniste|ebeniste|d[ée]coration d'int[ée]rieur|أثاث|موبيليا|اثاث/i, "fourniture"],
  [/caf[ée]|coffee|restaurant|brunch|p[aâ]tisserie|boulangerie|مقهى|مطعم/i, "cafe"],
  [/salon|coiffure|beaut|spa|barber|حلاقة|تجميل/i, "beauty"],
  [/gym|sport|fitness|musculation|رياضة/i, "sport"],
  [/mode|fashion|boutique|v[êe]tement|ملابس|أزياء/i, "fashion"],
  [/immobilier|maison|villa|appartement|architecture|int[ée]rieur|عقار|منزل/i, "immo"],
  [/voyage|travel|tourisme|nature|سفر/i, "nature"],
  [/t[âa]che|todo|to-do|productivit|مهام|إدارة المهام|تنظيم يومي|agenda|planning|organisateur/i, "productivite"],
  [/agence|bureau|startup|entreprise|tech|saas|business|شركة/i, "business"],
  [/recette|cuisine|food|plat|أكل|طبخ/i, "food"],
];
const photoUrl = (id: string) => `https://images.unsplash.com/${id}?w=1600&q=80&auto=format&fit=crop`;

export function withSitePhotos(doc: string): string {
  if (!/<html[\s>]/i.test(doc)) return doc;
  /* les films/pages canvas se dessinent eux-mêmes : ne jamais y injecter de galerie */
  if (/<canvas[\s>]/i.test(doc) || /zin-video/i.test(doc)) return doc;
  /* Le thème se lit dans le TEXTE VISIBLE (titre + contenu sans balises) :
     chercher dans le HTML brut faisait matcher « spa » dans <span> ou « mode »
     dans « Modern » — fausses détections qui donnaient des photos de salon
     à une application de tâches. */
  const docText = doc
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .slice(0, 6000);
  /* Thème inconnu : on ne devine plus « café » (c'était la source des photos
     sans rapport : une app de tâches recevait des photos de café/salon).
     Sans thème reconnu, aucun remplacement thématique et aucune galerie
     forcée — les photos du modèle restent, seuls les picsum sont neutralisés
     par le pool bureau générique. */
  const theme = PHOTO_THEMES.find(([re]) => re.test(docText))?.[1];
  const pool = [...(SITE_PHOTOS[theme ?? "business"] ?? []), ...SITE_PHOTOS.business];
  let next = 0;
  const take = () => pool[next++ % pool.length];
  /* 1) picsum (injoignable) → Unsplash vérifié, en préservant l'ordre du document */
  let out = doc.replace(/https?:\/\/picsum\.photos\/[^\s"'<>)]+/gi, () => photoUrl(take()));
  /* 1bis) correction inter-thèmes : le modèle récite souvent des ID Unsplash
     d'un autre sujet (un café pour un magasin de meubles). Si l'ID appartient
     à un pool connu différent du thème détecté, on le remplace par une photo
     du bon thème — le sujet de la photo suit enfin le sujet du site. */
  const themeExplicit = PHOTO_THEMES.find(([re]) => re.test(docText))?.[1];
  if (themeExplicit && themeExplicit !== "cafe") {
    const owner = new Map<string, string>();
    for (const [name, ids] of Object.entries(SITE_PHOTOS)) for (const id of ids) owner.set(id, name);
    const themePool = SITE_PHOTOS[themeExplicit] ?? [];
    let ti = 0;
    out = out.replace(/images\.unsplash\.com\/(photo-[\w-]+)/gi, (whole, id: string) => {
      const owned = owner.get(id.toLowerCase()) ?? owner.get(id);
      if (!owned || owned === themeExplicit) return whole;
      const replacement = themePool[ti++ % themePool.length];
      return whole.replace(id, replacement);
    });
  }
  /* 2) compléter jusqu'à 5 photos Unsplash si le modèle en a mis moins —
     SEULEMENT pour un thème lieu/vitrine reconnu : une app-outil (tâches,
     gestion, dashboard) ne reçoit pas de galerie décorative sans rapport. */
  const GALLERY_THEMES = new Set(["cafe", "food", "beauty", "sport", "fashion", "immo", "nature", "fourniture", "riad"]);
  const present = new Set([...out.matchAll(/images\.unsplash\.com\/(photo-[\w-]+)/gi)].map((m) => m[1]));
  if (theme && GALLERY_THEMES.has(theme) && present.size < 5) {
    const missing = pool.filter((id) => !present.has(id)).slice(0, 5 - present.size);
    if (missing.length) {
      const figures = missing
        .map((id) => `<figure style="margin:0;border-radius:16px;overflow:hidden;background:linear-gradient(135deg,#e7e5e4,#d6d3d1)"><img src="${photoUrl(id)}" alt="Photo du lieu" loading="lazy" style="display:block;width:100%;height:100%;object-fit:cover;aspect-ratio:4/3"></figure>`)
        .join("");
      const gallery = `<section data-zin-photos="1" style="max-width:1150px;margin:0 auto;padding:48px 20px"><h2 style="font-size:28px;margin:0 0 20px">Galerie</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px">${figures}</div></section>`;
      out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${gallery}</body>`) : out + gallery;
    }
  }
  return out;
}

function SiteFrame({ doc, title, device }: { doc: string; title: string; device: "desktop" | "phone" }) {
  return (
    <div className="rt-site-stage" data-device={device}>
      <iframe title={title} srcDoc={withNavScrollFix(withSitePhotos(doc))} sandbox={SANDBOX} referrerPolicy="no-referrer" allow="fullscreen; clipboard-write" />
    </div>
  );
}

/* The page at the exact video size (720 × 1280 for a Reel…), shrunk to fit the chat, while
   the recorder inside it captures the canvas (see recorder.ts). */
function RecordStage({ doc, width, height, title }: { doc: string; width: number; height: number; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const fit = () => setScale(Math.max(0.05, Math.min((element.clientWidth - 24) / width, (element.clientHeight - 24) / height)));
    fit();
    element.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, height]);
  return (
    <div className="rt-site-stage rt-rec-stage" ref={box}>
      <div className="rt-rec-frame" style={{ width: Math.round(width * scale), height: Math.round(height * scale) }}>
        <iframe title={title} srcDoc={doc} sandbox={SANDBOX} referrerPolicy="no-referrer" style={{ width, height, transform: `scale(${scale})` }} />
      </div>
    </div>
  );
}

type Recording = {
  token: string;
  seconds: number;
  width: number;
  height: number;
  phase: "loading" | "recording" | "done" | "error";
  startedAt?: number;
  overlay?: boolean;
  blob?: Blob;
  url?: string;
  mime?: string;
  /** frames per second the page really drew while it was recorded */
  fps?: number;
  error?: string;
  redraw?: boolean;
};

/* The page in a hidden 390 px frame, looked at for phone bugs (see site-tools.ts). */
function PhoneCheck({ doc, onResult }: { doc: string; onResult: (issues: PhoneIssue[]) => void }) {
  const token = useMemo(() => Math.random().toString(36).slice(2), []);
  const frame = useMemo(() => withPhoneChecker(doc, token), [doc, token]);
  useEffect(() => {
    let done = false;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; token?: string; issues?: PhoneIssue[] } | null;
      if (done || data?.type !== "ohf-phone-check" || data.token !== token) return;
      done = true;
      onResult(Array.isArray(data.issues) ? data.issues.slice(0, 6) : []);
    };
    window.addEventListener("message", onMessage);
    // a page that never settles is not held against it
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        onResult([]);
      }
    }, 15_000);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [token, onResult]);
  return <iframe className="rt-phone-probe" title="Phone check" aria-hidden tabIndex={-1} srcDoc={frame} sandbox="allow-scripts" />;
}

type PhotoJob = { done: number; total: number; failed: number };

/* Panneau de personnalisation sans code : champs simples au-dessus d'un
   aperçu en direct. Chaque modification réécrit le HTML via les fonctions
   pures de site-visual-editor.ts, puis « Appliquer » remplace le code du
   message (onCode) — le visiteur ne voit jamais le HTML. */
function VisualPanel({
  code, live, title, device, onChange, onApply, onCancel,
}: {
  code: string;
  live: string;
  title: string;
  device: "desktop" | "phone";
  onChange: (code: string) => void;
  onApply: () => void;
  onCancel: () => void;
}) {
  const texts = siteTexts(code);
  const images = listSiteImages(code);
  const accent = detectAccent(code) ?? "#93C572";
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const upload = (oldSrc: string, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === "string") onChange(replaceSiteImage(code, oldSrc, reader.result)); };
    reader.readAsDataURL(file);
  };
  const sections: { kind: SectionKind; label: string }[] = [
    { kind: "texte", label: "📝 Section texte" },
    { kind: "galerie", label: "🖼 Galerie photos" },
    { kind: "produits", label: "🛍 Produits" },
    { kind: "contact", label: "📞 Contact / WhatsApp" },
    { kind: "avis", label: "⭐ Avis clients" },
  ];
  return (
    <div className="rt-visual">
      <div className="rt-visual-fields">
        <b>🎨 Personnaliser — sans code</b>
        <label>Nom du site (onglet)
          <input value={texts.title} onChange={(e) => onChange(applySiteTexts(code, { ...texts, title: e.target.value }))} />
        </label>
        <label>Grand titre
          <input value={texts.heading} onChange={(e) => onChange(applySiteTexts(code, { ...texts, heading: e.target.value }))} />
        </label>
        <label>Texte d'introduction
          <textarea rows={3} value={texts.intro} onChange={(e) => onChange(applySiteTexts(code, { ...texts, intro: e.target.value }))} />
        </label>
        <label>Couleur principale
          <span className="rt-visual-color">
            <input type="color" value={accent} onChange={(e) => onChange(swapAccent(code, e.target.value))} />
            <code>{accent}</code>
          </span>
        </label>
        {images.length ? (
          <div className="rt-visual-images">
            <b>Images et logo ({images.length}) — remplacez par un lien ou votre fichier</b>
            {images.map((img) => (
              <div className="rt-visual-img" key={img.src}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt="" aria-hidden="true" loading="lazy" />
                <span className="rt-visual-img-main">
                  <span>{img.isLogo ? "⭐ Logo" : img.alt || "Image"}</span>
                  <input
                    placeholder="https://… (nouvelle image)"
                    value={urlDrafts[img.src] ?? ""}
                    onChange={(e) => setUrlDrafts((d) => ({ ...d, [img.src]: e.target.value }))}
                  />
                </span>
                <button type="button" className="rt-btn rt-btn--sm" disabled={!urlDrafts[img.src]?.trim()} onClick={() => onChange(replaceSiteImage(code, img.src, urlDrafts[img.src].trim()))}>Lien ✔</button>
                <label className="rt-btn rt-btn--sm rt-visual-upload">📁 Fichier<input type="file" accept="image/*" hidden onChange={(e) => upload(img.src, e.target.files?.[0])} /></label>
              </div>
            ))}
          </div>
        ) : null}
        <div className="rt-visual-sections">
          <b>Ajouter au site :</b>
          <div>
            {sections.map((s) => (
              <button key={s.kind} type="button" className="rt-btn rt-btn--sm" onClick={() => onChange(addSiteSection(code, s.kind))}>{s.label}</button>
            ))}
          </div>
        </div>
        <div className="rt-editor-actions">
          <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={onApply}>▶ Appliquer et voir le résultat</button>
          <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={onCancel}>✕ Annuler</button>
        </div>
      </div>
      <div className="rt-editor-live">
        <span className="rt-editor-live-label">Aperçu en direct</span>
        <SiteFrame doc={live} title={title} device={device} />
      </div>
    </div>
  );
}

export function SiteBlock({
  code: rawCode,
  closed,
  pending,
  published,
  onPublished,
  onFix,
  onCode,
  onSide,
}: {
  code: string;
  closed: boolean;
  pending: boolean;
  published?: string;
  onPublished: (url: string) => void;
  /** ouvre ce site dans le panneau latéral du chat (vue partagée façon Arena) */
  onSide?: (code: string) => void;
  /** sends the phone check's findings to the model as the next message */
  onFix?: (text: string) => void;
  /** replaces this page's code in the message (after the photo swap) */
  onCode?: (code: string) => void;
}) {
  /* a film that calls a skeleton helper it forgot to define still plays (film-runtime.ts) */
  const code = useMemo(() => repairFilm(rawCode), [rawCode]);
  const [view, setView] = useState<"preview" | "code">("preview");
  /* Éditeur intégré : le visiteur modifie le HTML et voit le résultat en
     direct, puis applique — le code du message est remplacé (onCode). */
  const [draft, setDraft] = useState<string | null>(null);
  const [liveDoc, setLiveDoc] = useState("");
  /* Personnalisation sans code : même principe que l'éditeur, mais piloté
     par des champs (textes, couleur, images, sections) au lieu du HTML. */
  const [vdraft, setVdraft] = useState<string | null>(null);
  const [vlive, setVlive] = useState("");
  useEffect(() => {
    if (vdraft === null) return;
    const t = setTimeout(() => setVlive(withStorageShim(withSitePhotos(vdraft))), 450);
    return () => clearTimeout(t);
  }, [vdraft]);
  useEffect(() => {
    if (draft === null) return;
    const t = setTimeout(() => setLiveDoc(withStorageShim(withSitePhotos(draft))), 450);
    return () => clearTimeout(t);
  }, [draft]);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [full, setFull] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [approvePublish, setApprovePublish] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [copied, setCopied] = useState("");
  const [reload, setReload] = useState(0);
  const done = closed || !pending;
  const doc = useMemo(() => (done ? withStorageShim(withSitePhotos(code)) : ""), [done, code]);
  const [issues, setIssues] = useState<PhoneIssue[] | null>(null);
  const [checkRun, setCheckRun] = useState(0);
  const onChecked = useCallback((found: PhoneIssue[]) => setIssues(found), []);
  useEffect(() => setIssues(null), [code, checkRun]);
  const photos = useMemo(() => (done ? stockPhotos(code) : []), [done, code]);
  const [photoJob, setPhotoJob] = useState<PhotoJob | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const canRecord = useMemo(() => done && looksRecordable(code), [done, code]);
  /* a film or video page can come back thin (a small fast model writes a test card) — offer
     the model a concrete, measurable brief for a richer one */
  const thin = useMemo(() => (done && canRecord ? drawingScore(code) : null), [done, canRecord, code]);
  const [recFormat, setRecFormat] = useState<RecordFormat>("9:16");
  const [recSeconds, setRecSeconds] = useState<number>(10);
  const [recHd, setRecHd] = useState(false);
  /* a film made on the Films page says its shape and length (<meta name="zin-video">) */
  useEffect(() => {
    if (!done) return;
    const hint = videoHint(code);
    if (!hint) return;
    setRecFormat(hint.format);
    setRecSeconds(hint.seconds);
  }, [done, code]);
  const [rec, setRec] = useState<Recording | null>(null);
  const [, setTick] = useState(0);
  const recording = rec?.phase === "loading" || rec?.phase === "recording";
  const recToken = recording ? rec?.token : undefined;
  const recDoc = useMemo(() => (recToken && rec ? withRecorder(doc, recToken, rec.seconds) : ""), [doc, recToken]); // eslint-disable-line react-hooks/exhaustive-deps
  const recUrl = useRef("");
  useEffect(() => () => {
    if (recUrl.current) URL.revokeObjectURL(recUrl.current);
  }, []);

  /* The recorder inside the frame says when it starts, then sends the finished file. */
  useEffect(() => {
    if (!recToken) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as RecordMessage | null;
      if (!data || data.type !== "ohf-rec" || data.token !== recToken) return;
      if (data.phase === "started") {
        setRec((current) => (current?.token === recToken ? { ...current, phase: "recording", startedAt: Date.now(), overlay: data.overlay } : current));
      } else if (data.phase === "done" && data.blob instanceof Blob) {
        if (recUrl.current) URL.revokeObjectURL(recUrl.current);
        const url = URL.createObjectURL(data.blob);
        recUrl.current = url;
        setRec((current) => (current?.token === recToken ? { ...current, phase: "done", blob: data.blob, url, mime: data.mime, width: data.width, height: data.height, fps: data.fps } : current));
      } else if (data.phase === "error") {
        const why = recordErrorText(data.reason, data.message);
        setRec((current) => (current?.token === recToken ? { ...current, phase: "error", error: why.text, redraw: why.redraw } : current));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [recToken]);

  /* Give up if the page never starts, or never finishes. */
  useEffect(() => {
    if (!recToken || !rec) return;
    const waiting = rec.phase === "loading";
    const timer = setTimeout(
      () =>
        setRec((current) =>
          current?.token === recToken && (current.phase === "loading" || current.phase === "recording")
            ? { ...current, phase: "error", error: waiting ? "The page did not start — no animated canvas was found in it." : "The recording did not finish — try again.", redraw: waiting }
            : current,
        ),
      waiting ? 15_000 : (rec.seconds + 20) * 1000,
    );
    const ticker = rec.phase === "recording" ? setInterval(() => setTick((n) => n + 1), 500) : undefined;
    return () => {
      clearTimeout(timer);
      if (ticker) clearInterval(ticker);
    };
  }, [recToken, rec?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = () => {
    const size = recordSize(recFormat, recHd);
    setFull(false);
    setView("preview");
    setRec({ token: Math.random().toString(36).slice(2), seconds: recSeconds, width: size.width, height: size.height, phase: "loading" });
  };
  const videoName = (extension: string) => `${slug(title)}.${extension}`;
  const downloadVideo = () => {
    if (!rec?.url) return;
    const link = document.createElement("a");
    link.href = rec.url;
    link.download = videoName(rec.mime === "video/mp4" ? "mp4" : "webm");
    document.body.append(link);
    link.click();
    link.remove();
  };
  const videoToMontage = () => {
    if (!rec?.blob) return;
    void sendClipToMontage(rec.blob, videoName(rec.mime === "video/mp4" ? "mp4" : "webm"), rec.seconds).then(() => {
      deliverToMontage("un enregistrement");
    });
  };

  /* Each placeholder photo becomes a picture made from its alt text (free image model,
     one at a time), then the page's code is updated in the chat. */
  const realPhotos = async () => {
    if (!onCode || photoJob || !photos.length) return;
    const list = photos.slice(0, 10);
    const swaps = new Map<string, string>();
    let failed = 0;
    setPhotoNote("");
    setPhotoJob({ done: 0, total: list.length, failed: 0 });
    for (const [index, photo] of list.entries()) {
      try {
        const response = await fetch("/api/router/media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "image", prompt: photo.prompt, ratio: photo.ratio, enhance: true }),
        });
        const data = (await response.json().catch(() => null)) as { url?: string } | null;
        if (response.ok && data?.url) swaps.set(photo.url, new URL(data.url, window.location.origin).href);
        else failed++;
      } catch {
        failed++;
      }
      setPhotoJob({ done: index + 1, total: list.length, failed });
    }
    setPhotoJob(null);
    if (swaps.size) onCode(swapPhotos(code, swaps));
    setPhotoNote(
      swaps.size
        ? `🖼 ${swaps.size} photo${swaps.size > 1 ? "s" : ""} replaced${failed ? ` (${failed} could not be made — press again later)` : ""}.${published ? " Publish again to update the live link." : ""}`
        : "The image service did not answer — try again in a minute.",
    );
  };
  const title = useMemo(() => /<title[^>]*>([^<]*)<\/title>/i.exec(code)?.[1]?.trim() || "Site", [code]);
  const lineCount = code.split("\n").length;

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const flash = (what: string) => {
    setCopied(what);
    setTimeout(() => setCopied(""), 1400);
  };

  /* Same exit as the chat's pages: the folder GitHub Pages expects, packed as a zip. */
  const [exporting, setExporting] = useState(false);
  const exportPages = async () => {
    setExporting(true);
    setPublishError("");
    try {
      const response = await fetch("/api/sites/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html: doc }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(response.status === 401 ? "Sign in again first." : data?.error ?? `Export failed (${response.status})`);
      }
      const blob = await response.blob();
      const name = (response.headers.get("content-disposition") ?? "").match(/filename="([^"]+)"/)?.[1] ?? "site-github-pages.zip";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      flash("export");
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : String(error));
    } finally {
      setExporting(false);
    }
  };

  const publish = async () => {
    setPublishing(true);
    setPublishError("");
    try {
      const response = await fetch("/api/router/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html: withSitePhotos(code) }),
      });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) throw new Error(response.status === 401 ? "Sign in again first." : data?.error ?? `Publishing failed (${response.status})`);
      onPublished(new URL(data.url, window.location.origin).href);
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : String(error));
    } finally {
      setPublishing(false);
    }
  };

  if (!done) {
    return (
      <div className="rt-site rt-site--building">
        <div className="rt-site-bar">
          <Spinner />
          <b>Building the page…</b>
          <span className="rt-faint">{lineCount} lines</span>
        </div>
        <pre className="rt-site-tail">{code.split("\n").slice(-7).join("\n")}</pre>
      </div>
    );
  }

  const deviceToggle = (
    <div className="rt-seg" role="group" aria-label="Screen size">
      <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} title="Computer">
        🖥️
      </button>
      <button type="button" aria-pressed={device === "phone"} onClick={() => setDevice("phone")} title="Phone">
        📱
      </button>
    </div>
  );

  const exportButton = (
    <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={() => void exportPages()} disabled={exporting} title="Download a folder that GitHub Pages serves for free">
      {exporting ? "Packing…" : copied === "export" ? "⬇ Downloaded" : "⬇ GitHub Pages"}
    </button>
  );

  const publishButton = published ? null : (
    <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => setApprovePublish(true)} disabled={publishing}>
      {publishing ? "Publishing…" : "🔗 Publish"}
    </button>
  );

  const phoneRow =
    issues === null ? (
      <div className="rt-phone-row">
        <Spinner /> <span>📱 Checking the page on a phone…</span>
      </div>
    ) : issues.length ? (
      <div className="rt-phone-row rt-phone-row--bad">
        <details>
          <summary>
            ⚠ Phone check: {issues.length} problem{issues.length > 1 ? "s" : ""} found
          </summary>
          <ol>
            {issues.map((issue, index) => (
              <li key={index}>{issue.text}</li>
            ))}
          </ol>
        </details>
        {onFix ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onFix(phoneFixRequest(issues))}>
            🛠 Fix for phone
          </button>
        ) : null}
      </div>
    ) : (
      <div className="rt-phone-row rt-phone-row--ok">
        <span>✅ Phone check: no layout problems found</span>
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setCheckRun((n) => n + 1)} title="Check again">
          ↻
        </button>
      </div>
    );

  const overlay =
    full && typeof document !== "undefined"
      ? createPortal(
          <div className="rt-site-full" role="dialog" aria-label={title}>
            <div className="rt-site-full-bar">
              <b className="rt-site-title">{title}</b>
              {deviceToggle}
              {exportButton}
              {publishButton}
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(false)}>
                ✕ Close
              </button>
            </div>
            <SiteFrame doc={doc} title={title} device={device} />
          </div>,
          document.querySelector(".rt") ?? document.body,
        )
      : null;

  return (
    <div className="rt-site">
      <div className="rt-site-bar">
        <b className="rt-site-title">🌐 {title}</b>
        <div className="rt-seg" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
            Preview
          </button>
          <button type="button" aria-pressed={view === "code"} onClick={() => setView("code")}>
            Code
          </button>
        </div>
        {view === "preview" ? deviceToggle : null}
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setReload((n) => n + 1)} title="Reload the preview">
          ↻
        </button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(true)}>
          ⤢ Full screen
        </button>
      </div>
      {view === "preview" && recording && rec && recDoc ? (
        <RecordStage key={rec.token} doc={recDoc} width={rec.width} height={rec.height} title={title} />
      ) : view === "preview" ? (
        <SiteFrame key={reload} doc={doc} title={title} device={device} />
      ) : draft !== null ? (
        <div className="rt-editor">
          <textarea
            className="rt-editor-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            spellCheck={false}
            aria-label="HTML editor"
          />
          <div className="rt-editor-live">
            <span className="rt-editor-live-label">Aperçu en direct</span>
            <SiteFrame doc={liveDoc || withStorageShim(withSitePhotos(draft))} title={title} device={device} />
          </div>
          <div className="rt-editor-actions">
            <button
              type="button"
              className="rt-btn rt-btn--sm rt-btn--primary"
              onClick={() => {
                if (onCode) onCode(draft);
                setDraft(null);
                setView("preview");
                flash("applied");
              }}
            >
              ▶ Appliquer et voir le résultat
            </button>
            <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={() => setDraft(code)}>
              ↩ Réinitialiser
            </button>
            <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={() => setDraft(null)}>
              ✕ Annuler
            </button>
            <span className="rt-faint">{draft.split("\n").length} lignes — l'aperçu se met à jour pendant que vous écrivez</span>
          </div>
        </div>
      ) : (
        <pre className="rt-site-code">
          <code>{code}</code>
        </pre>
      )}
      <div className="rt-site-actions">
        {onSide ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onSide(code)} title="اعرض المشروع في لوحة جنب الشات">
            🖥️ في الجنب
          </button>
        ) : null}
        {exportButton}
        {publishButton}
        <button
          type="button"
          className="rt-btn rt-btn--sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([code], { type: "text/html" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = `${slug(title)}.html`;
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
          }}
        >
          ⬇ Download .html
        </button>
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(code).then(() => flash("code"))}>
          {copied === "code" ? "Copied" : "Copy code"}
        </button>
        {onCode ? (
          <button
            type="button"
            className="rt-btn rt-btn--sm"
            onClick={() => {
              setDraft(code);
              setView("code");
            }}
            title="Modifier le HTML directement, avec aperçu en direct"
          >
            {copied === "applied" ? "✔ Appliqué" : "✏️ Modifier le code"}
          </button>
        ) : null}
        {onCode ? (
          <button
            type="button"
            className="rt-btn rt-btn--sm rt-btn--primary"
            onClick={() => { setVdraft(code); setView("preview"); }}
            title="Personnaliser le site sans code : textes, couleur, images et logo, sections"
          >
            🎨 Personnaliser (sans code)
          </button>
        ) : null}
        {photos.length && onCode ? (
          <button
            type="button"
            className="rt-btn rt-btn--sm"
            onClick={() => void realPhotos()}
            disabled={Boolean(photoJob)}
            title="Replace the placeholder photos with pictures made from their descriptions (free image model, about 10 s each)"
          >
            {photoJob ? `🖼 Making photos… ${photoJob.done}/${photoJob.total}` : `🖼 Real photos (${Math.min(photos.length, 10)})`}
          </button>
        ) : null}
        {!closed ? (
          <>
            <span className="rt-site-warn">⚠ The page was cut off before its end, so parts of it do not work.</span>
            {onFix ? (
              <button
                type="button"
                className="rt-btn rt-btn--sm rt-btn--primary"
                onClick={() =>
                  onFix(
                    "Your page was cut off before the end (the length limit), so its script and last sections are missing. Send the FULL page again, complete and shorter: fewer sections, at most 6 items per list, short descriptions, and close every tag.",
                  )
                }
              >
                🧩 Finish the page
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      {vdraft !== null && onCode ? (
        <VisualPanel
          code={vdraft}
          live={vlive || withStorageShim(withSitePhotos(vdraft))}
          title={title}
          device={device}
          onChange={setVdraft}
          onCancel={() => setVdraft(null)}
          onApply={() => { onCode(vdraft); setVdraft(null); flash("applied"); }}
        />
      ) : null}
      {photoNote ? <p className="rt-faint rt-photo-note">{photoNote}</p> : null}
      {canRecord ? (
        <div className="rt-rec-row">
          {recording && rec ? (
            <>
              <span className="rt-rec-live">
                <span className="rt-rec-dot" aria-hidden />
                {rec.phase === "loading"
                  ? "Starting the recorder…"
                  : `Recording ${Math.min(rec.seconds, Math.floor((Date.now() - (rec.startedAt ?? Date.now())) / 1000))} / ${rec.seconds} s — ${rec.width}×${rec.height}`}
              </span>
              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setRec(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <b className="rt-rec-label">🎥 Video</b>
              <select className="rt-rec-select" value={recFormat} onChange={(event) => setRecFormat(event.target.value as RecordFormat)} aria-label="Video shape">
                {RECORD_FORMATS.map((format) => (
                  <option key={format.id} value={format.id}>
                    {format.label}
                  </option>
                ))}
              </select>
              <select className="rt-rec-select" value={recSeconds} onChange={(event) => setRecSeconds(Number(event.target.value))} aria-label="Length">
                {RECORD_SECONDS.map((seconds) => (
                  <option key={seconds} value={seconds}>
                    {seconds} s
                  </option>
                ))}
              </select>
              <label className="rt-rec-hd" title="1080 px instead of 720 px (heavier)">
                <input type="checkbox" checked={recHd} onChange={(event) => setRecHd(event.target.checked)} /> HD
              </label>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={startRecording} title="Plays the animation from the start at the video size and records it">
                🎥 Record
              </button>
              {thin?.thin && onFix ? (
                <button
                  type="button"
                  className="rt-btn rt-btn--sm"
                  onClick={() => onFix(richerAsk(thin))}
                  title={`${thin.lines} lines of drawing code in ${thin.functions} functions — a fuller film has far more. Ask for a richer one.`}
                >
                  💎 Make it richer
                </button>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {rec?.phase === "error" ? (
        <div className="rt-phone-row rt-phone-row--bad rt-rec-error">
          <span>⚠ {rec.error}</span>
          {rec.redraw && onFix ? (
            <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onFix(MAKE_RECORDABLE)}>
              🎬 Make it recordable
            </button>
          ) : null}
        </div>
      ) : null}
      {rec?.phase === "done" && rec.url ? (
        <div className="rt-rec-result">
          <video src={rec.url} controls playsInline loop muted autoPlay data-shape={rec.width > rec.height ? "wide" : rec.width < rec.height ? "tall" : "square"} />
          <div className="rt-rec-info">
            <b>
              ✅ {rec.seconds} s video · {rec.width}×{rec.height} · {rec.mime === "video/mp4" ? "MP4" : "WebM"}
            </b>
            {rec.overlay ? <span className="rt-site-warn">⚠ Some text is HTML on top of the canvas, so it is not in the video.</span> : null}
            {rec.fps !== undefined && rec.fps < 20 ? (
              <span className="rt-site-warn">
                ⚠ This device drew only {rec.fps} frames per second, so the video may look choppy — record at 720 px (not HD), close other tabs, or record on a computer.
              </span>
            ) : null}
            {rec.mime !== "video/mp4" ? <span className="rt-faint">This browser records WebM — send it to Montage to export an MP4 for Instagram.</span> : null}
            <div className="rt-rec-buttons">
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={downloadVideo}>
                ⬇ Download
              </button>
              <button type="button" className="rt-btn rt-btn--sm" onClick={videoToMontage}>
                🎬 Send to Montage
              </button>
              {rec.overlay && onFix ? (
                <button type="button" className="rt-btn rt-btn--sm" onClick={() => onFix(MAKE_RECORDABLE)}>
                  🎬 Make it recordable
                </button>
              ) : null}
              <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setRec(null)} title="Close">
                ✕
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {done ? (() => {
        const audit = auditSiteComplet(doc);
        return (
          <div className={audit.complete ? "rt-phone-row rt-phone-row--ok" : "rt-phone-row rt-phone-row--bad"}>
            <details>
              <summary>🧪 Contrôle de complétude — Score : {audit.score}/100 · {audit.passed}/{audit.total} critères — {audit.complete ? "page complète ✔ (critères critiques au vert)" : "pas encore complète"}</summary>
              <ul>
                {audit.checks.map((c) => (
                  <li key={c.label}>{c.ok ? "✅" : c.critical ? "🛑" : "⚠️"} {c.label}{c.detail ? ` — ${c.detail}` : ""}{c.ok ? "" : ` · 🎫 ${checkOwner(c.label)}`}</li>
                ))}
              </ul>
            </details>
            {!audit.complete && onFix ? (
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => onFix(completenessFixRequest(doc))}>
                🧩 Compléter la page
              </button>
            ) : null}
            {onFix && (!audit.complete || (issues && issues.length > 0)) ? (
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => onFix(observationFixRequest(doc, issues ?? []))} title="Audit + contrôle téléphone fusionnés : une seule correction complète">
                🔁 Tout corriger (observation complète{audit.score ? ` · score ${audit.score}/100` : ""})
              </button>
            ) : null}
          </div>
        );
      })() : null}
      {done && onFix ? (
        <div className="rt-phone-row">
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => onFix(variantRequest(doc))} title="Même site, autre direction de design : comparer avant de choisir">
            🅱️ Générer la variante B (autre direction)
          </button>
        </div>
      ) : null}
      {done && siteMap(doc).length > 1 ? (
        <div className="rt-phone-row">
          <details>
            <summary>🗺️ Carte du site — {siteMap(doc).length} sections (demande un changement par section : « dans #tarifs, … »)</summary>
            <ul>
              {siteMap(doc).map((s) => (
                <li key={s.id}><code>#{s.id}</code>{s.heading ? ` — ${s.heading}` : ""}</li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}
      {phoneRow}
      {issues === null ? <PhoneCheck key={`${checkRun}`} doc={doc} onResult={onChecked} /> : null}
      {published ? (
        <div className="rt-site-link">
          <span>✅ Live:</span>
          <a href={published} target="_blank" rel="noreferrer noopener">
            {published.replace(/^https?:\/\//, "")}
          </a>
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(published).then(() => flash("link"))}>
            {copied === "link" ? "Copied" : "Copy link"}
          </button>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setApprovePublish(true)} disabled={publishing} title="Publish this version (new link)">
            {publishing ? "…" : "🔄 Publish again"}
          </button>
        </div>
      ) : null}
      {approvePublish && done ? (() => {
        const audit = auditSiteComplet(doc);
        const open = audit.checks.filter((c) => !c.ok);
        return (
          <div className="rt-phone-row rt-phone-row--bad" role="dialog" aria-label="Approbation avant publication">
            <p style={{ margin: "0 0 6px" }}><b>🙋 Approbation avant publication</b> — rien ne part en ligne sans ton oui (façon OpenAgents).</p>
            <ul style={{ margin: "0 0 8px" }}>
              <li>📊 Score de complétude : <b>{audit.score}/100</b> ({audit.passed}/{audit.total} critères)</li>
              <li>🗺️ {siteMap(doc).length} section(s) : {siteMap(doc).map((s) => `#${s.id}`).join(" · ") || "—"}</li>
              {open.length
                ? open.map((c) => <li key={c.label}>{c.critical ? "🛑" : "⚠️"} {c.label} · 🎫 {checkOwner(c.label)}</li>)
                : <li>✅ Aucun ticket ouvert</li>}
            </ul>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" disabled={publishing} onClick={() => { setApprovePublish(false); void publish(); }}>
                {audit.complete ? "✔ Approuver et publier" : "✔ Publier quand même (je sais ce qui manque)"}
              </button>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={() => setApprovePublish(false)}>
                Annuler
              </button>
            </div>
          </div>
        );
      })() : null}
      {publishError ? <p className="rt-error" style={{ margin: "6px 0 0" }}>⚠ {publishError}</p> : null}
      {overlay}
    </div>
  );
}
