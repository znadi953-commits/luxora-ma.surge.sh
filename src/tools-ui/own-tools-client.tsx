"use client";

import { useCallback, useEffect, useState } from "react";

import { DEMO_TOOLS } from "@/tools/demos";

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
  /* "Nothing yet" before the first answer arrives is the same lie as an empty list: the page said
     nothing was saved while the request was still in flight, and a user coming back from the chat
     saw exactly that. The empty state is only shown once we know it is empty. */
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/tools");
      const data = (await response.json()) as { tools?: OwnTool[] };
      setTools(data.tools ?? []);
    } catch {
      setTools([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
    /* coming back to the tab after writing a tool in the chat is the normal path here */
    const again = () => void load();
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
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

  /* One click, one real tool: the same API the agent uses, so it is tested before it is listed. */
  const addDemo = async (demo: (typeof DEMO_TOOLS)[number]) => {
    setBusy(demo.name);
    setError("");
    setOut(null);
    try {
      const response = await fetch("/api/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: demo.name,
          description: demo.description,
          params: demo.params,
          code: demo.code,
          sample: demo.sample,
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string; test?: string };
      if (!data.ok) throw new Error(data.error ?? "The tool did not pass its test.");
      setOut({ name: demo.name, ok: true, text: `added and tested on a real sample:\n\n${data.test ?? ""}` });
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

      <section className="ztl-demo">
        <h2>Try one now — no agent, one click</h2>
        <p>
          Four tools a business actually asks for, ready to add in a second. Each one goes through the same door as the agent&rsquo;s own: it is run
          on a real sample first, and only then saved to your account.
        </p>
        <div className="ztl-demo-grid">
          {DEMO_TOOLS.map((demo) => (
            <div key={demo.name} className="ztl-demo-card">
              <div className="ztl-demo-head">
                <code>{demo.name}</code>
                <span>{demo.label}</span>
              </div>
              <p>{demo.description}</p>
              <p className="ztl-demo-sample">sample: {demo.shows}</p>
              <button type="button" disabled={busy === demo.name || tools.some((tool) => tool.name === demo.name)} onClick={() => void addDemo(demo)}>
                {tools.some((tool) => tool.name === demo.name) ? "In your list ✓" : busy === demo.name ? "testing…" : "Add this tool"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {!loaded ? <p className="ztl-empty">Reading your tools…</p> : null}

      {loaded && tools.length === 0 ? (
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
