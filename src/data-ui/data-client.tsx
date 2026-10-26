"use client";

import { useCallback, useEffect, useState } from "react";

/* /data — the backend a page built in the chat needs.

   A project is a slug, a key and a mode. Its endpoint answers JSON from any origin, so the page
   you generated can keep a form submission, a booking, a waiting list. Nothing else to install,
   nothing to pay: it is a table in this studio's Postgres with a small, fixed REST face. */

type Project = {
  id: string;
  name: string;
  slug: string;
  secret: string;
  mode: "open" | "key";
  note: string;
  endpoints: { list: string; item: string };
  snippet: string;
  recent?: { id: string; data: unknown; created_at: string }[];
};

export function DataClient() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"open" | "key">("open");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/data").catch(() => null);
    if (!response?.ok) return;
    const data = (await response.json()) as { projects?: Project[] };
    setProjects(data.projects ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = useCallback(async () => {
    if (!name.trim()) return;
    setBusy(true);
    setNote("");
    try {
      const response = await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, mode }),
      });
      const data = (await response.json()) as { project?: Project; error?: string };
      if (data.error) setNote(data.error);
      else {
        setName("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }, [load, mode, name]);

  const drop = useCallback(
    async (id: string) => {
      await fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "drop", id }) });
      await load();
    },
    [load],
  );

  return (
    <main className="zs-page zdt">
      <div className="zsg-head">
        <h1>Backend</h1>
        <p>
          A page built in the chat is one HTML file — it has nowhere to keep a form submission. This gives it a real endpoint: a project with a
          public address, an API key and JSON records in the studio&apos;s database. Call it from your page with <code>fetch</code>, from any
          origin, with no account and no install.
        </p>
      </div>

      <section className="zdt-new">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="what it is for — e.g. leads-form, bookings, waiting-list" />
        <select value={mode} onChange={(event) => setMode(event.target.value === "key" ? "key" : "open")}>
          <option value="open">open: anyone reads, the key writes</option>
          <option value="key">private: the key reads and writes</option>
        </select>
        <button type="button" onClick={() => void create()} disabled={busy || !name.trim()}>
          {busy ? "creating…" : "Create"}
        </button>
      </section>
      {note ? <p className="zdt-note">{note}</p> : null}

      {projects.length === 0 ? (
        <p className="zdt-empty">No project yet. Create one and the page you generated can start saving data.</p>
      ) : (
        <div className="zdt-list">
          {projects.map((project) => (
            <article key={project.id} className="zdt-card">
              <header>
                <div>
                  <h2>{project.name}</h2>
                  <p>
                    <code>{project.endpoints.list}</code> · {project.mode === "open" ? "open read · key write" : "key only"}
                  </p>
                </div>
                <div className="zdt-actions">
                  <button type="button" onClick={() => setOpen(open === project.id ? "" : project.id)}>
                    {open === project.id ? "hide" : "endpoint & snippet"}
                  </button>
                  <button type="button" onClick={() => void drop(project.id)} className="zdt-danger">
                    delete
                  </button>
                </div>
              </header>

              {open === project.id ? (
                <div className="zdt-detail">
                  <pre>{project.snippet}</pre>
                  <p className="zdt-note">
                    The key is shown once, when the project is made. With mode <b>open</b>, reads need no key and writes do — so keep the key out
                    of a public page: send writes from your own machine, or make the project <b>private</b> and proxy through a server.
                  </p>
                </div>
              ) : null}

              {project.recent?.length ? (
                <ul className="zdt-rows">
                  {project.recent.slice(0, 5).map((row) => (
                    <li key={row.id}>
                      <code>{JSON.stringify(row.data).slice(0, 120)}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="zdt-empty">No records yet.</p>
              )}
            </article>
          ))}
        </div>
      )}

      <p className="zdt-foot">
        The endpoint takes JSON and answers JSON: <code>GET/POST /api/data/&lt;slug&gt;</code>, <code>PATCH/DELETE /api/data/&lt;slug&gt;/&lt;id&gt;</code>.
        It is not a query language and never will be — an endpoint a stranger can shape into arbitrary SQL is how the last generation of
        backends got breached. 6 projects, 5,000 records each, 24 KB a record.
      </p>
    </main>
  );
}
