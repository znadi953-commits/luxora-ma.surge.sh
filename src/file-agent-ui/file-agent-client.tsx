"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FILE_AGENT_COPY, type FileAgentError } from "@/file-agent/copy";
import {
  ACCEPT_EXTENSIONS,
  CONVERSIONS,
  CONVERSION_NOTES,
  FORMATS,
  INPUT_FORMAT_IDS,
  MAX_FILE_BYTES,
  formatFromName,
  safeBaseName,
  targetsFor,
  type ConversionNote,
  type FormatId,
  type InputFormatId,
} from "@/file-agent/formats";
import { dirOf, useLang, type Lang } from "@/i18n/lang";

import "./file-agent.css";

type Result = {
  url: string;
  name: string;
  bytes: number;
  tool: string;
  note: ConversionNote;
  pages?: number;
};

const UNITS: Record<Lang, string[]> = {
  fr: ["o", "Ko", "Mo", "Go"],
  en: ["B", "KB", "MB", "GB"],
  ar: ["بايت", "كيلوبايت", "ميغابايت", "غيغابايت"],
};

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function bytesLabel(bytes: number, lang: Lang): string {
  const locale = lang === "fr" ? "fr-FR" : lang === "ar" ? "ar-MA" : "en-GB";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS[lang].length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit ? 1 : 0 }).format(value)} ${UNITS[lang][unit]}`;
}

function responseFilename(header: string | null, fallback: string): string {
  const encoded = header?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      /* fall through to the ASCII / computed name */
    }
  }
  return header?.match(/filename="([^"]+)"/i)?.[1] ?? fallback;
}

export function FileAgentClient({ initialLang }: { initialLang: Lang }) {
  const [lang] = useLang(initialLang);
  const copy = FILE_AGENT_COPY[lang];
  const maxMb = MAX_FILE_BYTES / 1024 / 1024;
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<InputFormatId | null>(null);
  const [target, setTarget] = useState<FormatId | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<FileAgentError | "">("");
  const [result, setResult] = useState<Result | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const resultUrl = useRef<string | null>(null);

  const targets = useMemo(() => (source ? targetsFor(source) : []), [source]);

  const clearResult = useCallback(() => {
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = null;
    setResult(null);
  }, []);

  useEffect(() => () => {
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
  }, []);

  const takeFile = useCallback((next: File) => {
    clearResult();
    setError("");
    const from = formatFromName(next.name);
    if (!from) {
      setFile(null);
      setSource(null);
      setTarget(null);
      setError("invalid_file");
      return;
    }
    if (next.size > MAX_FILE_BYTES) {
      setFile(null);
      setSource(null);
      setTarget(null);
      setError("too_large");
      return;
    }
    setFile(next);
    setSource(from);
    setTarget(targetsFor(from)[0]?.to ?? null);
  }, [clearResult]);

  const reset = useCallback(() => {
    clearResult();
    setFile(null);
    setSource(null);
    setTarget(null);
    setError("");
    if (input.current) input.current.value = "";
  }, [clearResult]);

  const convert = useCallback(async () => {
    if (!file || !source) {
      setError("no_file");
      return;
    }
    if (!target) {
      setError("no_target");
      return;
    }
    setBusy(true);
    setError("");
    clearResult();
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("target", target);
      const response = await fetch("/api/file-agent/convert", { method: "POST", body });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { code?: string };
        setError(data.code && data.code in copy.errors ? (data.code as FileAgentError) : "conversion_failed");
        return;
      }
      const blob = await response.blob();
      if (!blob.size) {
        setError("conversion_failed");
        return;
      }
      const extension = response.headers.get("x-file-agent-output") || target;
      const name = responseFilename(response.headers.get("content-disposition"), `${safeBaseName(file.name)}.${extension}`);
      const rawNote = response.headers.get("x-file-agent-note") || "";
      const note = (CONVERSION_NOTES as readonly string[]).includes(rawNote)
        ? (rawNote as ConversionNote)
        : (CONVERSIONS.find((route) => route.from === source && route.to === target)?.note ?? "raster");
      const rawPages = Number(response.headers.get("x-file-agent-pages"));
      const url = URL.createObjectURL(blob);
      resultUrl.current = url;
      setResult({
        url,
        name,
        bytes: blob.size,
        tool: response.headers.get("x-file-agent-tool") || "unknown",
        note,
        pages: Number.isFinite(rawPages) && rawPages > 0 ? rawPages : undefined,
      });
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  }, [file, source, target, clearResult, copy.errors]);

  const facts = [
    fill(copy.facts.formats, { count: INPUT_FORMAT_IDS.length }),
    copy.facts.model,
    fill(copy.facts.limit, { max: maxMb }),
    copy.facts.tool,
  ];

  return (
    <main className="zcv-page" lang={lang} dir={dirOf(lang)}>
      <header className="zcv-head">
        <p className="zcv-kicker">{copy.head.kicker}</p>
        <h1>{copy.head.title} <span>{copy.head.accent}</span></h1>
        <p className="zcv-lead">{copy.head.lead}</p>
      </header>

      <ul className="zcv-facts" aria-label={copy.head.kicker}>
        {facts.map((fact) => <li key={fact}>{fact}</li>)}
      </ul>

      <section className="zcv-converter" aria-labelledby="zcv-converter-title">
        <h2 id="zcv-converter-title" className="zcv-sr">{copy.form.convert}</h2>
        <form onSubmit={(event) => { event.preventDefault(); void convert(); }}>
          <div
            className="zcv-drop"
            data-over={over}
            data-has-file={Boolean(file)}
            onDragOver={(event) => { event.preventDefault(); if (!busy) setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              const next = event.dataTransfer.files?.[0];
              if (next && !busy) takeFile(next);
            }}
          >
            <input
              ref={input}
              type="file"
              accept={ACCEPT_EXTENSIONS}
              hidden
              disabled={busy}
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (next) takeFile(next);
                event.target.value = "";
              }}
            />
            <svg className="zcv-drop-icon" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path d="M7 4h12l6 6v18H7z" stroke="currentColor" strokeWidth="1.7" />
              <path d="M19 4v7h6M11 20h10M11 24h7" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            {file && source ? (
              <div className="zcv-file">
                <span className="zcv-file-type" dir="ltr">{FORMATS[source].label}</span>
                <div>
                  <p className="zcv-file-label">{copy.form.selected}</p>
                  <p className="zcv-file-name" dir="ltr">{file.name}</p>
                  <p className="zcv-file-size">{bytesLabel(file.size, lang)}</p>
                </div>
                <button type="button" className="zcv-quiet" onClick={() => input.current?.click()} disabled={busy}>{copy.form.change}</button>
              </div>
            ) : (
              <div className="zcv-drop-empty">
                <strong>{over ? copy.form.dropActive : copy.form.drop}</strong>
                <p>{fill(copy.form.accept, { max: maxMb })}</p>
                <button type="button" className="zcv-primary zcv-browse" onClick={() => input.current?.click()} disabled={busy}>{copy.form.browse}</button>
              </div>
            )}
          </div>

          {file ? (
            <fieldset className="zcv-targets" disabled={busy}>
              <legend>{copy.form.target}</legend>
              <div className="zcv-target-grid">
                {targets.map((route) => (
                  <button
                    type="button"
                    key={route.to}
                    className="zcv-target"
                    data-active={target === route.to}
                    aria-pressed={target === route.to}
                    title={copy.notes[route.note]}
                    onClick={() => { setTarget(route.to); clearResult(); setError(""); }}
                  >
                    <span dir="ltr">{FORMATS[route.to].label}</span>
                    <small>{copy.notes[route.note]}</small>
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {error ? <p className="zcv-error" role="alert">{copy.errors[error]}</p> : null}

          <div className="zcv-actions">
            <button type="submit" className="zcv-primary" disabled={!file || !target || busy}>
              {busy ? copy.form.converting : copy.form.convert}
            </button>
            {file ? <button type="button" className="zcv-quiet" onClick={reset} disabled={busy}>{copy.form.reset}</button> : null}
          </div>
          {busy ? <div className="zcv-progress" role="status"><span /></div> : null}
        </form>
      </section>

      <div aria-live="polite">
        {result ? (
          <section className="zcv-result" aria-labelledby="zcv-result-title">
            <div className="zcv-result-top">
              <div>
                <p className="zcv-result-kicker">{copy.result.title}</p>
                <h2 id="zcv-result-title" dir="ltr">{result.name}</h2>
              </div>
              <span className="zcv-ok" aria-hidden="true">✓</span>
            </div>
            <dl className="zcv-result-meta">
              <div><dt>{copy.result.tool}</dt><dd dir="ltr"><code>{result.tool}()</code></dd></div>
              <div><dt>{copy.result.size}</dt><dd>{bytesLabel(result.bytes, lang)}</dd></div>
              {result.pages ? <div><dt>Σ</dt><dd>{fill(copy.result.pages, { count: result.pages })}</dd></div> : null}
            </dl>
            <p className="zcv-result-note">{copy.notes[result.note]}</p>
            <div className="zcv-actions">
              <a className="zcv-primary" href={result.url} download={result.name}>{copy.result.download}</a>
              <button type="button" className="zcv-quiet" onClick={reset}>{copy.result.again}</button>
            </div>
          </section>
        ) : null}
      </div>

      <details className="zcv-matrix">
        <summary>
          <span><strong>{copy.matrix.title}</strong><small>{copy.matrix.lead}</small></span>
          <span className="zcv-matrix-count" dir="ltr">{CONVERSIONS.length}</span>
        </summary>
        <div className="zcv-matrix-table" role="table" aria-label={copy.matrix.title}>
          <div className="zcv-matrix-row zcv-matrix-head" role="row">
            <span role="columnheader">{copy.matrix.source}</span><span role="columnheader">{copy.matrix.targets}</span>
          </div>
          {INPUT_FORMAT_IDS.map((from) => (
            <div className="zcv-matrix-row" role="row" key={from}>
              <strong role="cell" dir="ltr">{FORMATS[from].label}</strong>
              <div role="cell" className="zcv-matrix-targets">
                {targetsFor(from).map((route) => <span key={route.to} dir="ltr" title={copy.notes[route.note]}>{FORMATS[route.to].label}</span>)}
              </div>
            </div>
          ))}
        </div>
      </details>

      <section className="zcv-engines" aria-labelledby="zcv-engines-title">
        <h2 id="zcv-engines-title">{copy.engines.title}</h2>
        <div className="zcv-engine-grid">
          {copy.engines.cards.map((card) => (
            <article className="zcv-engine" key={card.title}>
              <h3>{card.title}</h3>
              <p>{card.body}</p>
              <p className="zcv-cannot">{card.cannot}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="zcv-limits" aria-labelledby="zcv-limits-title">
        <h2 id="zcv-limits-title">{copy.limits.title}</h2>
        <ul>{copy.limits.lines.map((line) => <li key={line}>{fill(line, { max: maxMb })}</li>)}</ul>
      </section>
    </main>
  );
}
