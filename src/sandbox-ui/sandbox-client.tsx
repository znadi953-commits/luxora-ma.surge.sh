"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* /sandbox — run something and see what really happens.

   JavaScript runs on the server, in the locked `node:vm` context the agent's `run_code` tool uses
   (no network, no files, 4 seconds) — the same code path, so what passes here is what the agent can
   trust. Python runs *in the browser* through Pyodide (WebAssembly): the interpreter is downloaded
   once from a public CDN, nothing is sent anywhere, and the page says so plainly when the CDN cannot
   be reached. HTML gets a live preview in a sandboxed frame with no network. */

type RunResult = {
  ok: boolean;
  output: string[];
  value: string | null;
  error: string | null;
  ms: number;
  timedOut: boolean;
  text: string;
  session?: { name: string; runs: number; state: string[]; files: string[] } | null;
  hadState?: string[];
};

type Session = { name: string; runs: number; state: { key: string; type: string }[]; files: string[]; updated_at: string };

const JS_STARTER = `// JavaScript, on the server, in a locked sandbox. Return a value or print it.
const prices = [149, 249, 349];
const withDelivery = prices.map((price, index) => price + (index === 0 ? 20 : 35));
console.log("prices + delivery:", withDelivery);
const total = withDelivery.reduce((sum, value) => sum + value, 0);
const wrong = [1, 2, 3].map((n) => n * 2).filter((n) => n > 4);
console.log("edge check:", JSON.stringify(wrong));
return { total, average: Math.round(total / withDelivery.length) };`;

const PY_STARTER = `# Python, in your browser (Pyodide / WebAssembly). Nothing is uploaded.
import json
prices = {"petit": 149, "grand": 249}
delivery = {"casa": 20, "ailleurs": 35}
rows = [{"modele": name, "prix": price, "casa": price + delivery["casa"]} for name, price in prices.items()]
print(json.dumps(rows, ensure_ascii=False, indent=1))
sum(price for price in prices.values())`;

const HTML_STARTER = `<!doctype html>
<html><head><meta charset="utf-8">
<style>
  body { margin:0; font:16px/1.5 system-ui; background:#0f1012; color:#e7e9ec; display:grid; place-items:center; height:100vh; }
  .card { padding:28px 34px; border-radius:16px; border:1px solid #2a2d33; background:#15171a; text-align:center; }
  b { color:#b6f09c; font-size:28px; }
</style></head>
<body><div class="card">Prix dyal l-grand modele<br><b>249 DH</b><br><small>+ 20 DH livraison Casa</small></div></body></html>`;

type Tab = "js" | "python" | "html";

export function SandboxClient() {
  const [tab, setTab] = useState<Tab>("js");
  const [code, setCode] = useState(JS_STARTER);
  const [python, setPython] = useState(PY_STARTER);
  const [html, setHtml] = useState(HTML_STARTER);
  const [result, setResult] = useState<RunResult | null>(null);
  const [pyOut, setPyOut] = useState("");
  const [busy, setBusy] = useState("");
  const [pyState, setPyState] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const [session, setSession] = useState("");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [pyNote, setPyNote] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  const loadSessions = useCallback(async () => {
    const response = await fetch("/api/sandbox").catch(() => null);
    if (!response?.ok) return;
    const data = (await response.json()) as { sessions?: Session[] };
    setSessions(data.sessions ?? []);
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const runJs = useCallback(async () => {
    setBusy("js");
    setResult(null);
    try {
      const response = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, session: session.trim() || undefined }),
      });
      const data = (await response.json()) as RunResult;
      setResult(data);
      if (session.trim()) void loadSessions();
    } catch (error) {
      setResult({ ok: false, output: [], value: null, error: String(error), ms: 0, timedOut: false, text: String(error) });
    } finally {
      setBusy("");
    }
  }, [code, loadSessions, session]);

  /* Pyodide is loaded the first time the Python tab is opened, not before: 10 MB is not worth
     spending on someone who came to run JavaScript. */
  const loadPy = useCallback(async () => {
    if (pyState === "loading" || pyState === "ready") return;
    setPyState("loading");
    setPyNote("downloading the Python runtime (WebAssembly)…");
    try {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.js";
      await new Promise<void>((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("the CDN did not answer"));
        document.head.appendChild(script);
      });
      const loader = (window as unknown as { loadPyodide: (options: { indexURL: string; stdout?: (line: string) => void }) => Promise<{ runPythonAsync: (code: string) => Promise<unknown> }> }).loadPyodide;
      const py = await loader({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/",
        stdout: (line: string) => setPyOut((current) => `${current}${line}\n`),
      });
      (window as unknown as { __zinPy?: unknown }).__zinPy = py;
      setPyState("ready");
      setPyNote("Python runs in your browser — nothing is uploaded.");
    } catch (error) {
      setPyState("failed");
      setPyNote(`The Python runtime could not be loaded (${error instanceof Error ? error.message : "no network to the CDN"}). The rest of the page still works.`);
    }
  }, [pyState]);

  useEffect(() => {
    if (tab === "python") void loadPy();
  }, [tab, loadPy]);

  const runPy = useCallback(async () => {
    setPyOut("");
    setBusy("python");
    try {
      const py = (window as unknown as { __zinPy?: { runPythonAsync: (code: string) => Promise<unknown> } }).__zinPy;
      if (!py) throw new Error("the Python runtime is not loaded yet");
      const value = await py.runPythonAsync(python);
      if (value !== undefined && value !== null) setPyOut((current) => `${current}${String(value)}\n`);
    } catch (error) {
      setPyOut((current) => `${current}${error instanceof Error ? error.message : String(error)}\n`);
    } finally {
      setBusy("");
    }
  }, [python]);

  const current = tab === "js" ? code : tab === "python" ? python : html;
  const setCurrent = tab === "js" ? setCode : tab === "python" ? setPython : setHtml;
  const run = tab === "js" ? runJs : tab === "python" ? runPy : undefined;

  return (
    <main className="zs-page sbx">
      <div className="zsg-head">
        <h1>Sandbox</h1>
        <p>
          Run it and read what really happened. JavaScript runs on the server in the same locked context the agent uses to test its own code; Python
          runs in your browser through WebAssembly; HTML gets a live preview. No network, no files, no secrets — and the output is the output, not a
          description of it.
        </p>
      </div>

      <div className="sbx-tabs">
        {(["js", "python", "html"] as Tab[]).map((entry) => (
          <button key={entry} type="button" data-on={tab === entry} onClick={() => setTab(entry)}>
            {entry === "js" ? "JavaScript · server" : entry === "python" ? "Python · browser" : "HTML · live"}
          </button>
        ))}
        {run ? (
          <button type="button" className="sbx-run" disabled={busy !== ""} onClick={() => void run()}>
            {busy ? "running…" : "Run ⌘↵"}
          </button>
        ) : (
          <button type="button" className="sbx-run" onClick={() => frame.current?.contentWindow?.location.reload()}>
            Render
          </button>
        )}
      </div>

      <div className="sbx-session">
        <label>
          <span>notebook</span>
          <input
            value={session}
            onChange={(event) => setSession(event.target.value.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase().slice(0, 32))}
            placeholder="optional: a name to keep the variables and files in"
          />
        </label>
        {sessions.length > 0 ? (
          <div className="sbx-chips">
            {sessions.slice(0, 6).map((entry) => (
              <button key={entry.name} type="button" data-on={session === entry.name} onClick={() => setSession(entry.name)}>
                {entry.name} · {entry.runs} runs{entry.state.length ? ` · ${entry.state.map((item) => item.key).join(", ")}` : ""}
                {entry.files.length ? ` · files ${entry.files.join(", ")}` : ""}
              </button>
            ))}
          </div>
        ) : null}
        {result?.session ? (
          <p className="sbx-kept">
            kept in “{result.session.name}”: {result.session.state.length ? `state {${result.session.state.join(", ")}}` : "no state — return an object to keep variables"}
            {result.session.files.length ? ` · files ${result.session.files.join(", ")}` : ""}
          </p>
        ) : null}
        {result?.hadState?.length ? (
          <p className="sbx-kept">started with {result.hadState.length} variable(s) from the last run: {result.hadState.join(", ")}</p>
        ) : null}
      </div>

      <div className="sbx-grid">
        <textarea
          className="sbx-code"
          spellCheck={false}
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && run) {
              event.preventDefault();
              void run();
            }
          }}
        />

        <div className="sbx-out">
          {tab === "html" ? (
            <iframe ref={frame} className="sbx-frame" title="HTML preview" sandbox="allow-scripts" srcDoc={html} />
          ) : tab === "python" ? (
            <>
              <div className="sbx-head">
                <span data-state={pyState}>{pyState === "ready" ? "python ready" : pyState === "loading" ? "loading…" : pyState === "failed" ? "unavailable" : "not loaded"}</span>
                <span>{pyNote}</span>
              </div>
              <pre className="sbx-console">{pyOut || "The output appears here."}</pre>
            </>
          ) : (
            <>
              <div className="sbx-head">
                <span data-state={result ? (result.ok ? "ok" : "fail") : "idle"}>{result ? (result.ok ? "ran" : "failed") : "not run"}</span>
                <span>{result ? `${result.ms} ms${result.timedOut ? " · timeout" : ""}` : "the server runs it in a vm with a 4-second limit"}</span>
              </div>
              <pre className="sbx-console">
                {result ? [result.output.join("\n"), result.value ? `\nreturned: ${result.value}` : "", result.error ? `\nerror: ${result.error}` : ""].filter(Boolean).join("\n") || "(nothing printed)" : "The output appears here."}
              </pre>
            </>
          )}
        </div>
      </div>

      <p className="zsg-close">
        The same route is what the agent calls with <code>run_code</code> and what a tool made by <code>make_tool</code> runs in — so a snippet that
        passes here is a snippet the agent can ship. The JavaScript context has no <code>require</code>, no <code>process</code>, no{" "}
        <code>fetch</code> and no filesystem.
      </p>
    </main>
  );
}
