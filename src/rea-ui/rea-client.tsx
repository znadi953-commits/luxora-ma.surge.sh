"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";

import { Icons } from "@/app-shell/icons";
import { REA_TOOLS } from "@/rea/tools";
import type { Line } from "@/tools/types";

/* RE lab — REA's tool families, hosted. Drop a file or type a command, and the run prints into
   the terminal on the right. Everything is static analysis: bytes in, answer out. */

type Row = Line | { k: "echo"; text: string };

const WELCOME: Row[] = [
  { k: "title", text: "Zin RE lab — the REA tools, running here" },
  { k: "sub", text: "Static analysis of anything you drop or link: what it is, what it hides, what it talks to." },
  { k: "sep" },
  { k: "text", text: "Drop a file on the left, or type a command below. Type ls for the list, help for how it works." },
  { k: "text", text: "Example:  inspect https://example.com/app.apk   ·   js https://unpkg.com/react@18/umd/react.production.min.js" },
  { k: "sep" },
  { k: "ok", text: "Nothing is executed. No GDB, no Frida, no sandbox escape — the bytes never run." },
];

const EXAMPLES = ["ls", "help", "inspect https://example.com/favicon.ico", "js https://unpkg.com/react@18/umd/react.production.min.js", "iocs https://example.com"];

function RowView({ row }: { row: Row }) {
  if (row.k === "echo") {
    return (
      <div className="rx-line rx-echo">
        <span className="rx-prompt">zin@re:~$</span> {row.text}
      </div>
    );
  }
  if (row.k === "sep") return <div className="rx-sep" />;
  if (row.k === "kv") {
    return (
      <div className="rx-line rx-kv">
        <span className="rx-key">{row.key}</span>
        {row.href ? (
          <a href={row.href} target="_blank" rel="noreferrer noopener">
            {row.value}
          </a>
        ) : (
          <span className="rx-val">{row.value}</span>
        )}
      </div>
    );
  }
  if (row.k === "link") {
    return (
      <div className="rx-line">
        <a className="rx-link" href={row.href} target="_blank" rel="noreferrer noopener">
          {row.text}
        </a>
      </div>
    );
  }
  if (row.k === "image") {
    return (
      <div className="rx-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="rx-thumb" src={row.src} alt={row.alt ?? ""} loading="lazy" referrerPolicy="no-referrer" />
      </div>
    );
  }
  return <div className={`rx-line rx-${row.k}`}>{row.text}</div>;
}

export function ReaClient() {
  const [rows, setRows] = useState<Row[]>(WELCOME);
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [rows]);

  const append = useCallback((next: Row[]) => setRows((current) => [...current, ...next]), []);

  const send = useCallback(
    async (cmd: string, file?: File) => {
      const trimmed = cmd.trim();
      if ((!trimmed && !file) || busy) return;
      setBusy(true);
      setError("");
      append([{ k: "echo", text: trimmed || `inspect ${file?.name ?? ""}` }]);
      try {
        let response: Response;
        if (file) {
          const form = new FormData();
          form.append("file", file);
          form.append("cmd", trimmed || "inspect");
          response = await fetch("/api/rea", { method: "POST", body: form });
        } else {
          response = await fetch("/api/rea", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cmd: trimmed }),
          });
        }
        const data = (await response.json().catch(() => ({}))) as { run?: { lines?: Line[] }; error?: string; left?: number };
        if (!response.ok) {
          setError(data.error ?? `That run failed (${response.status}).`);
          if (response.status === 401) append([{ k: "err", text: "Sign in first — the lab is free but it is per account." }]);
          return;
        }
        if (typeof data.left === "number") setLeft(data.left);
        append(data.run?.lines ?? [{ k: "warn", text: "That run printed nothing." }]);
      } catch (problem) {
        setError(problem instanceof Error ? problem.message : "The request did not go through.");
      } finally {
        setBusy(false);
      }
    },
    [append, busy],
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = command;
    setCommand("");
    void send(value);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      setFileName(file.name);
      void send("", file);
    }
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    void send("", file);
  };

  return (
    <main className="rx-page">
      <header className="rx-head">
        <div>
          <h1 className="zn-h1" style={{ marginBottom: 4 }}>
            RE lab
          </h1>
          <p className="zn-sub" style={{ margin: "0 0 4px" }}>
            The <strong>REA</strong> reverse-engineering tool families — <strong>ELF, PE, Mach-O, WASM, APK/DEX, ZIP, PCAP, JavaScript, strings, entropy, hashes, hexdump, IOCs</strong> — ported to run
            here, in the browser request, on bytes you hand over. Free, no install, nothing executed.
          </p>
        </div>
        <div className="rx-head-side">
          <Link className="zn-btn zn-btn-ghost" href="/tools">
            <Icons.terminal /> Linux tools
          </Link>
          <button type="button" className="zn-btn zn-btn-ghost" onClick={() => setRows(WELCOME)}>
            <Icons.x /> Clear
          </button>
        </div>
      </header>

      <div className="rx-body">
        <aside className="rx-side">
          <div
            className={`rx-drop ${dragging ? "is-over" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") fileRef.current?.click();
            }}
          >
            <Icons.clip />
            <strong>Drop a file here</strong>
            <small>APK, ELF, PE, WASM, ZIP, PCAP, .pyc, bundle.js, image — up to 4 MB. It is read, never stored.</small>
            {fileName ? <code>{fileName}</code> : null}
            <input
              ref={fileRef}
              type="file"
              hidden
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>

          <div className="rx-tools">
            <span className="rx-group-title">Commands</span>
            {REA_TOOLS.filter((tool) => !["help", "ls"].includes(tool.id)).map((tool) => (
              <button
                key={tool.id}
                type="button"
                className="rx-card"
                onClick={() => {
                  setCommand(tool.id === "js" || tool.id === "iocs" ? `${tool.id} ` : tool.sample);
                  inputRef.current?.focus();
                }}
                title={tool.what}
              >
                <code>{tool.usage}</code>
                <small>{tool.what}</small>
              </button>
            ))}
          </div>

          <div className="rx-note">
            <strong>Why not the whole REA kit?</strong>
            <p>
              GDB, Frida, Rizin, apktool and the Ghidra bridge need native binaries on a machine. Vercel functions cannot run those, so the analysers that only read bytes were rewritten in
              TypeScript. The <Link href="/tools">local kit</Link> has the install lines for the rest.
            </p>
          </div>
        </aside>

        <section className="rx-term">
          <div className="rx-term-bar">
            <span className="rx-dots">
              <i /> <i /> <i />
            </span>
            <strong>rea · static analysis</strong>
            <span className="rx-count">{busy ? "running…" : left === null ? "free" : `${left} runs left this window`}</span>
          </div>

          <div className="rx-out">
            {rows.map((row, index) => (
              <RowView key={`${index}-${row.k}`} row={row} />
            ))}
            {busy ? <div className="rx-line rx-dim">working…</div> : null}
            {error ? <div className="rx-line rx-err">{error}</div> : null}
            <div ref={endRef} />
          </div>

          <form className="rx-form" onSubmit={onSubmit}>
            <span className="rx-prompt">zin@re:~$</span>
            <input
              ref={inputRef}
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              placeholder={busy ? "wait for the current run…" : "inspect https://example.com/app.apk"}
              aria-label="RE lab command"
              spellCheck={false}
              autoComplete="off"
            />
            <button type="submit" className="zn-btn zn-btn-primary" disabled={busy || !command.trim()}>
              {busy ? "Running" : "Run"}
            </button>
          </form>

          <div className="rx-examples">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setCommand(example);
                  inputRef.current?.focus();
                }}
              >
                {example}
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
