"use client";

import { useCallback, useEffect, useState } from "react";

/* /tools — the tools the agent built for this account.

   Not a list of promises: every row here passed its own test before it was saved, and every row can
   be run again by hand (the button) with the arguments it was created with. Delete one and it is
   gone from the agent's vocabulary too. */

type OwnTool = { id: string; name: string; description: string; params: Record<string, string>; uses: number; at: string; chars: number };

export function OwnToolsClient() {
  const [tools, setTools] = useState<OwnTool[]>([]);
  const [busy, setBusy] = useState("");
  const [out, setOut] = useState<{ name: string; text: string; ok: boolean } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/tools");
      const data = (await response.json()) as { tools?: OwnTool[] };
      setTools(data.tools ?? []);
    } catch {
      setTools([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (name: string) => {
    setBusy(name);
    setError("");
    setOut(null);
    try {
      const response = await fetch("/api/tools", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = (await response.json()) as { ok?: boolean; text?: string; error?: string; removed?: boolean };
      if (data.error) throw new Error(data.error);
      if (data.text) setOut({ name, text: data.text, ok: Boolean(data.ok) });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("");
    }
  };

  const drop = async (name: string) => {
    setBusy(name);
    try {
      await fetch("/api/tools", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "drop", name }) });
      await load();
    } finally {
      setBusy("");
    }
  };

  return (
    <main className="zs-page ztl">
      <div className="zsg-head">
        <h1>Tools the agent wrote</h1>
        <p>
          When a job needs a computation Zin does not have, the agent writes the tool itself: it runs it once with a real sample, keeps it only if it
          answers, and then uses it like any other tool — in that run and in every later one. Every row here passed that test. Run one again, or
          delete it and it leaves the agent&rsquo;s vocabulary with it.
        </p>
      </div>

      {error ? <p className="zsg-error">{error}</p> : null}

      {tools.length === 0 ? (
        <p className="ztl-empty">
          Nothing yet. Ask the agent for something it has to compute twice — a price formatter for your shop, a checker for your codes, a parser for a
          format you use — and it writes the tool, tests it, and it appears here.
        </p>
      ) : null}

      <ul className="ztl-list">
        {tools.map((tool) => (
          <li key={tool.id}>
            <div className="ztl-top">
              <code>{tool.name}</code>
              <span>{tool.uses} run{tool.uses === 1 ? "" : "s"}</span>
              {Object.keys(tool.params).length ? <span>{Object.keys(tool.params).join(", ")}</span> : <span>no arguments</span>}
              <span>{new Date(tool.at).toISOString().slice(0, 10)}</span>
            </div>
            <p>{tool.description}</p>
            <div className="ztl-actions">
              <button type="button" disabled={busy === tool.name} onClick={() => void run(tool.name)}>
                {busy === tool.name ? "running…" : "Run it"}
              </button>
              <button type="button" className="ztl-drop" disabled={busy === tool.name} onClick={() => void drop(tool.name)}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>

      {out ? (
        <section className="ztl-out">
          <div className="ztl-top">
            <code>{out.name}</code>
            <span data-ok={out.ok}>{out.ok ? "ran" : "failed"}</span>
          </div>
          <pre>{out.text}</pre>
        </section>
      ) : null}

      <p className="zsg-close">
        These tools run in the same locked JavaScript sandbox as <code>/sandbox</code> and the agent&rsquo;s <code>run_code</code>: no network, no files,
        no environment, four seconds. Nothing of yours is shared between accounts.
      </p>
    </main>
  );
}
