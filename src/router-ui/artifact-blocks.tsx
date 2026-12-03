"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* LibreChat-style artifacts: Mermaid diagrams, SVG drawings and React
   components written by the model run live in a sandboxed frame (their
   libraries come from public CDNs). Diagrams export as SVG or PNG; diagrams
   and components can be published as a link like the chat's sites. */

export type ArtifactKind = "mermaid" | "svg" | "react";

export function artifactKind(lang: string, code: string): ArtifactKind | null {
  if (lang === "mermaid" || lang === "mmd") return "mermaid";
  if (lang === "svg" || ((lang === "xml" || lang === "html" || !lang) && /^\s*<svg[\s>]/i.test(code) && /<\/svg>\s*$/i.test(code))) return "svg";
  if ((lang === "jsx" || lang === "tsx" || lang === "react") && /export\s+default/.test(code)) return "react";
  if (/^(js|javascript|ts|typescript)$/.test(lang) && /export\s+default/.test(code) && /from\s+["']react["']/.test(code) && /<[A-Za-z][^>]*>/.test(code)) return "react";
  return null;
}

const MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
const SUCRASE = "https://esm.sh/sucrase@3.35.1";
const REACT = "19.3.1";
const IMPORTS = {
  react: `https://esm.sh/react@${REACT}`,
  "react/": `https://esm.sh/react@${REACT}/`,
  "react-dom": `https://esm.sh/react-dom@${REACT}?external=react`,
  "react-dom/client": `https://esm.sh/react-dom@${REACT}/client?external=react`,
  "lucide-react": "https://esm.sh/lucide-react@1.61.0?external=react",
  recharts: "https://esm.sh/recharts@3.10.1?external=react,react-dom",
  "framer-motion": "https://esm.sh/framer-motion@14.6.0?external=react,react-dom",
};

/** JSON that is safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");

const REPORT = `const report = (data) => parent.postMessage({ type: "ohf-artifact", height: Math.ceil(document.documentElement.scrollHeight), ...data }, "*");
const fail = (error) => { const box = document.getElementById("err"); box.style.display = "block"; box.textContent = String((error && error.message) || error || "Unknown error"); report({ ok: false, error: box.textContent }); };`;

const ERROR_STYLE =
  "#err{display:none;margin:14px;padding:12px 14px;border-radius:10px;background:#fff1f1;color:#a40000;font:13px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap}";


/** Repairs the mermaid mistake models make most: an UNQUOTED edge label with
 *  parentheses ("E -->|Mesure (PV)| B") crashes the parser ("got 'PS'").
 *  Quoting every unquoted |label| is always valid mermaid, so do it blindly. */
export function sanitizeMermaid(code: string): string {
  return code.replace(/\|([^"|\n]+)\|/g, (whole, label: string) => {
    const text = label.trim();
    if (!text || text.startsWith('"')) return whole;
    return `|"${text.replace(/"/g, "'")}"|`;
  });
}

export function artifactDoc(kind: ArtifactKind, code: string): string {
  const head = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`;
  if (kind === "mermaid") {
    return `${head}<title>Diagram</title><style>html,body{margin:0;background:#fff;color:#111;font-family:ui-sans-serif,system-ui,sans-serif}#out{padding:16px;display:flex;justify-content:center}#out svg{max-width:100%;height:auto}${ERROR_STYLE}</style></head>
<body><div id="out"></div><div id="err"></div><script type="module">
${REPORT}
try {
  const { default: mermaid } = await import(${scriptJson(MERMAID)});
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "default", htmlLabels: false, flowchart: { htmlLabels: false }, fontFamily: "ui-sans-serif, system-ui, sans-serif" });
  const { svg } = await mermaid.render("d" + Math.random().toString(36).slice(2), ${scriptJson(sanitizeMermaid(code))});
  document.getElementById("out").innerHTML = svg;
  report({ ok: true, svg });
} catch (error) { fail("Diagram error — " + ((error && error.message) || error)); }
</script></body></html>`;
  }
  if (kind === "svg") {
    return `${head}<title>SVG</title><style>html,body{margin:0;background:#fff}body{display:flex;justify-content:center;align-items:center;min-height:120px;padding:12px;box-sizing:border-box}svg{max-width:100%;height:auto;max-height:80vh}</style></head>
<body>${code}<div id="err" hidden></div><script>${REPORT}report({ ok: true });</script></body></html>`;
  }
  return `${head}<title>React</title>
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
<script type="importmap">${scriptJson({ imports: IMPORTS })}</script>
<style>body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif}${ERROR_STYLE}</style></head>
<body><div id="root"></div><div id="err"></div><script type="module">
${REPORT}
window.addEventListener("error", (event) => fail(event.error || event.message));
window.addEventListener("unhandledrejection", (event) => fail(event.reason));
try {
  const { transform } = await import(${scriptJson(SUCRASE)});
  const source = ${scriptJson(code)}
    .replace(/export\\s+default\\s+(?=(?:async\\s+)?function\\b|class\\b)/, "const __Default = ")
    .replace(/export\\s+default\\s+/, "const __Default = ");
  const mount = '\\nimport { createRoot as __createRoot } from "react-dom/client";\\nimport { createElement as __h } from "react";\\n' +
    'const __C = typeof __Default !== "undefined" ? __Default : typeof App !== "undefined" ? App : null;\\n' +
    'if (!__C) throw new Error("No component found: the code needs export default function App()");\\n' +
    '__createRoot(document.getElementById("root")).render(__h(__C));\\n' +
    'new ResizeObserver(() => parent.postMessage({ type: "ohf-artifact", ok: true, height: Math.ceil(document.documentElement.scrollHeight) }, "*")).observe(document.body);\\n';
  const out = transform(source + mount, { transforms: ["jsx", "typescript"], jsxRuntime: "automatic", production: true, filePath: "App.tsx" }).code;
  const script = document.createElement("script");
  script.type = "module";
  script.textContent = out;
  script.onerror = () => fail("A library failed to load — components can import only react, lucide-react, recharts and framer-motion.");
  document.body.appendChild(script);
} catch (error) { fail(error); }
</script></body></html>`;
}

const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads";

const LABELS: Record<ArtifactKind, string> = { mermaid: "📊 Diagram", svg: "🖼️ SVG", react: "⚛️ React" };

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Draws an SVG on a white canvas at twice its size. */
async function svgToPng(svg: string): Promise<Blob> {
  const box = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  const width = Math.round(Number(box?.[1]) || Number(/\swidth="([\d.]+)(?:px)?"/.exec(svg)?.[1]) || 1200);
  const height = Math.round(Number(box?.[2]) || Number(/\sheight="([\d.]+)(?:px)?"/.exec(svg)?.[1]) || 800);
  const sized = svg.replace(/<svg\b([^>]*)>/, (_, attrs: string) => {
    const rest = attrs.replace(/\s(?:width|height)="[^"]*"/g, "").replace(/\sstyle="[^"]*"/, "");
    return `<svg${rest} width="${width}" height="${height}">`;
  });
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(2, 4096 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG failed"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}


/** Opens the rendered diagram in a print window — the visitor saves it as PDF. */
function savePdf(svg: string, name: string) {
  const win = window.open("", "_blank", "width=1100,height=800");
  if (!win) return;
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${name}</title><style>body{margin:24px;background:#fff}svg{max-width:100%;height:auto}@media print{body{margin:8px}}</style></head><body>${svg}<script>window.onload=()=>setTimeout(()=>window.print(),350)<\/script></body></html>`);
  win.document.close();
}

export function ArtifactBlock({
  kind,
  code,
  closed,
  pending,
  published,
  onPublished,
}: {
  kind: ArtifactKind;
  code: string;
  closed: boolean;
  pending: boolean;
  published?: string;
  onPublished: (url: string) => void;
}) {
  const [view, setView] = useState<"preview" | "code">("preview");
  const [full, setFull] = useState(false);
  const [svg, setSvg] = useState(kind === "svg" ? code : "");
  const [error, setError] = useState("");
  const [height, setHeight] = useState(kind === "react" ? 420 : 280);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState("");
  const [flash, setFlash] = useState("");
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const done = closed || !pending;
  const doc = useMemo(() => (done ? artifactDoc(kind, code) : ""), [done, kind, code]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const data = event.data as { type?: string; ok?: boolean; error?: string; svg?: string; height?: number } | null;
      if (data?.type !== "ohf-artifact") return;
      setError(data.ok === false ? data.error || "Error" : "");
      if (data.svg) setSvg(data.svg);
      if (data.height) setHeight(Math.min(Math.max(data.height, 120), kind === "react" ? 720 : 620));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [kind]);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const note = (what: string) => {
    setFlash(what);
    setTimeout(() => setFlash(""), 1400);
  };

  /* The page already exists here; this is the way out of the preview and onto free hosting: a
     folder with everything GitHub Pages expects, packed as a zip. Same button on every page the
     chat builds, because a site nobody can deploy is a screenshot. */
  const exportPages = async () => {
    setBusy("export");
    setError("");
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
      save(name, blob);
      note("export");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    setBusy("publish");
    setError("");
    try {
      const response = await fetch("/api/router/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ html: doc }) });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !data?.url) throw new Error(response.status === 401 ? "Sign in again first." : data?.error ?? `Publishing failed (${response.status})`);
      onPublished(new URL(data.url, window.location.origin).href);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  if (!done) {
    return (
      <div className="rt-site rt-site--building">
        <div className="rt-site-bar">
          <span className="rt-spin" aria-hidden />
          <b>{kind === "mermaid" ? "Drawing the diagram…" : kind === "react" ? "Writing the component…" : "Drawing…"}</b>
          <span className="rt-faint">{code.split("\n").length} lines</span>
        </div>
      </div>
    );
  }

  const name = kind === "mermaid" ? "diagram" : kind === "svg" ? "drawing" : "component";
  const overlay =
    full && typeof document !== "undefined"
      ? createPortal(
          <div className="rt-site-full" role="dialog" aria-label={LABELS[kind]}>
            <div className="rt-site-full-bar">
              <b className="rt-site-title">{LABELS[kind]}</b>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(false)}>
                ✕ Close
              </button>
            </div>
            <div className="rt-site-stage" data-device="desktop">
              <iframe title={LABELS[kind]} srcDoc={doc} sandbox={SANDBOX} referrerPolicy="no-referrer" />
            </div>
          </div>,
          document.querySelector(".rt") ?? document.body,
        )
      : null;

  return (
    <div className="rt-site rt-art" data-kind={kind}>
      <div className="rt-site-bar">
        <b className="rt-site-title">{LABELS[kind]}</b>
        <div className="rt-seg" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
            Preview
          </button>
          <button type="button" aria-pressed={view === "code"} onClick={() => setView("code")}>
            Code
          </button>
        </div>
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setReload((n) => n + 1)} title="Run again">
          ↻
        </button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => setFull(true)}>
          ⤢ Full screen
        </button>
      </div>
      {view === "preview" ? (
        <div className="rt-art-stage">
          <iframe
            key={reload}
            ref={frameRef}
            title={LABELS[kind]}
            srcDoc={doc}
            sandbox={SANDBOX}
            referrerPolicy="no-referrer"
            style={{ height }}
          />
        </div>
      ) : (
        <pre className="rt-site-code">
          <code>{code}</code>
        </pre>
      )}
      <div className="rt-site-actions">
        {kind !== "react" ? (
          <>
            <button type="button" className="rt-btn rt-btn--sm" disabled={!svg} onClick={() => save(`${name}.svg`, new Blob([svg], { type: "image/svg+xml" }))}>
              ⬇ SVG
            </button>
            <button
              type="button"
              className="rt-btn rt-btn--sm"
              disabled={!svg || busy === "png"}
              onClick={() => {
                setBusy("png");
                svgToPng(svg)
                  .then((blob) => save(`${name}.png`, blob))
                  .catch((caught: Error) => setError(caught.message))
                  .finally(() => setBusy(""));
              }}
            >
              {busy === "png" ? "…" : "⬇ PNG"}
            </button>
            <button type="button" className="rt-btn rt-btn--sm" disabled={!svg} onClick={() => savePdf(svg, `${name}.pdf`)}>
              ⬇ PDF
            </button>
          </>
        ) : (
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => save(`${name}.html`, new Blob([doc], { type: "text/html" }))}>
            ⬇ .html
          </button>
        )}
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(code).then(() => note("code"))}>
          {flash === "code" ? "Copied" : "Copy code"}
        </button>
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => void exportPages()} disabled={busy === "export"} title="A zip with index.html, 404.html, robots.txt, sitemap.xml, a manifest, a favicon and a GitHub Pages workflow — upload it and the site is online, free.">
          {busy === "export" ? "Packing…" : flash === "export" ? "Saved ✓" : "⬇ GitHub Pages"}
        </button>
        {kind !== "svg" && !published ? (
          <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" onClick={() => void publish()} disabled={busy === "publish"}>
            {busy === "publish" ? "Publishing…" : "🔗 Publish"}
          </button>
        ) : null}
      </div>
      {published ? (
        <div className="rt-site-link">
          <span>✅ Live:</span>
          <a href={published} target="_blank" rel="noreferrer noopener">
            {published.replace(/^https?:\/\//, "")}
          </a>
          <button type="button" className="rt-btn rt-btn--sm" onClick={() => void navigator.clipboard?.writeText(published).then(() => note("link"))}>
            {flash === "link" ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : null}
      {error ? <p className="rt-error rt-art-error">⚠ {error}</p> : null}
      {overlay}
    </div>
  );
}
