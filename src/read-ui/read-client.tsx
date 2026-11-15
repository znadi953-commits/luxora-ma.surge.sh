"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";

import { AGENT_PREFILL_KEY } from "@/app-shell/agent-prefill";

/* /read — a document in, Markdown out.
 *
 * Word, Excel, PowerPoint, PDF, CSV, HTML, JSON, plain text: the file is parsed on the server by
 * this project's own parsers (src/understand/office.ts + src/study/pdf.ts) — no key, no cloud, no
 * upload to anyone. What comes back can be copied, downloaded as .md, or handed to the agent as the
 * material of a question.
 *
 * The limits are printed on the page, not discovered later: a scanned PDF has no text, the old
 * binary .doc/.xls/.ppt cannot be read, images inside a document are not described.
 */

type Read = { markdown: string; kind: string; chars: number; note?: string; title?: string; name: string; bytes: number };

const ACCEPT = ".docx,.xlsx,.pptx,.pdf,.csv,.tsv,.json,.md,.markdown,.txt,.log,.html,.htm,.yml,.yaml,.xml,.srt,.vtt";

const KIND_LABEL: Record<string, string> = {
  docx: "Word",
  xlsx: "Excel",
  pptx: "PowerPoint",
  pdf: "PDF",
  csv: "CSV",
  tsv: "TSV",
  html: "HTML",
  json: "JSON",
  md: "Markdown",
  txt: "text",
};

export function ReadClient() {
  const [doc, setDoc] = useState<Read | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);

  const send = useCallback(async (body: FormData | string, label: string) => {
    setBusy(label);
    setError("");
    setDoc(null);
    try {
      const res = await fetch("/api/read", {
        method: "POST",
        ...(typeof body === "string" ? { headers: { "content-type": "application/json" }, body } : { body }),
      });
      const info = (await res.json().catch(() => ({}))) as Read & { error?: string };
      if (!res.ok) throw new Error(info.error || `reading failed (${res.status})`);
      setDoc(info);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  }, []);

  const takeFile = useCallback(
    async (file: File) => {
      if (file.size > 8 * 1024 * 1024) {
        setError("That file is over 8 MB — split it, or send the part you need.");
        return;
      }
      const form = new FormData();
      form.append("file", file);
      await send(form, file.name);
    },
    [send],
  );

  const copy = async () => {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(doc.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("the browser refused the clipboard — select the text and copy it");
    }
  };

  const download = () => {
    if (!doc) return;
    const name = `${(doc.title || doc.name || "document").replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "document"}.md`;
    const url = URL.createObjectURL(new Blob([doc.markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  };

  const toAgent = () => {
    if (!doc) return;
    try {
      sessionStorage.setItem(
        AGENT_PREFILL_KEY,
        JSON.stringify({
          text: `Ce document s’appelle « ${doc.name} » (${KIND_LABEL[doc.kind] ?? doc.kind}, ${doc.chars} caractères). Son contenu :\n\n${doc.markdown.slice(0, 12_000)}\n\nExplique-le-moi en français et dis-moi ce qui est important.`,
          send: false,
        }),
      );
    } catch {
      /* private mode: the link still opens the agent, only the text is lost */
    }
  };

  return (
    <main className="rd">
      <header className="rd-head">
        <h1>Lire un document</h1>
        <p>
          Word, Excel, PowerPoint, PDF, CSV, HTML, JSON ou texte — lu sur le serveur de Zin par notre propre code, <b>sans clé et sans
          cloud</b>, et il devient du Markdown : vous pouvez le copier, le télécharger en <code>.md</code>, ou l’envoyer à l’agent.
        </p>
      </header>

      <section
        className={`rd-drop${over ? " over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          const file = event.dataTransfer.files?.[0];
          if (file) void takeFile(file);
        }}
      >
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void takeFile(file);
            event.target.value = "";
          }}
          hidden
        />
        <div className="rd-drop-in">
          <b>{busy ? `lecture de ${busy}…` : "Déposez le fichier ici, ou cliquez"}</b>
          <span>.docx · .xlsx · .pptx · .pdf · .csv · .html · .json · .md · .txt — 8 MB l-akthar</span>
          <button type="button" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
            Khtar file
          </button>
        </div>
      </section>

      <details className="rd-paste">
        <summary>Wla lsa9 text directement</summary>
        <textarea value={pasted} onChange={(event) => setPasted(event.target.value)} placeholder="Lsa9 hna chi text, chi markdown, wla chi CSV…" rows={6} />
        <button
          type="button"
          disabled={!pasted.trim() || Boolean(busy)}
          onClick={() => void send(JSON.stringify({ text: pasted, name: "pasted.md" }), "l-text")}
        >
          Qra l-text
        </button>
      </details>

      {error ? <p className="rd-error">{error}</p> : null}

      {doc ? (
        <section className="rd-out">
          <div className="rd-meta">
            <span className="rd-kind">{KIND_LABEL[doc.kind] ?? doc.kind}</span>
            <span>{doc.name}</span>
            <span>
              {(doc.bytes / 1024).toFixed(0)} KB → {doc.chars.toLocaleString("en-GB")} 7arf
            </span>
            <div className="rd-actions">
              <button type="button" onClick={() => void copy()}>
                {copied ? "t-copiera ✓" : "Copier"}
              </button>
              <button type="button" onClick={download}>
                Telecharger .md
              </button>
              <Link href="/agent" onClick={toAgent} className="rd-agent">
                Sift l-agent
              </Link>
            </div>
          </div>
          {doc.note ? <p className="rd-note">⚠️ {doc.note}</p> : null}
          <pre className="rd-md">{doc.markdown.slice(0, 200_000)}</pre>
        </section>
      ) : null}

      <section className="rd-limits">
        <h2>Ach ma kaytqrach</h2>
        <ul>
          <li>
            <b>PDF scanné</b> (une image de la page) — il ne contient pas de texte, et il n’y a pas d’OCR ici sans clé. La page vous le dit
            directement quand vous le déposez.
          </li>
          <li>
            <b>.doc / .xls / .ppt</b> l-9dam (binary) — 3ndhom XML? la. 7elhom w s-jjelhom .docx/.xlsx wla PDF.
          </li>
          <li>
            <b>Image / graphique / couleurs</b> dans le document — le texte autour est lu, l’image n’est pas décrite.
          </li>
          <li>
            <b>.xlsx</b> : les 300 premières lignes de chaque feuille ; les formules apparaissent avec leur résultat (Excel enregistre la valeur).
          </li>
        </ul>
      </section>
    </main>
  );
}
