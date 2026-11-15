"use client";

/* /apis — free APIs, with the receipt.
 *
 * The page renders the catalogue; the browser then asks /api/free what each one answers right now,
 * and writes the status, the milliseconds and a piece of the reply next to the name. A row that says
 * "no key needed" has to survive being called in front of you.
 */

import { useCallback, useEffect, useState } from "react";

import { Icons } from "@/app-shell/icons";

import { APIS, CATEGORIES, GONE, type FreeApi } from "@/apis/catalog";
import type { Probe } from "@/apis/probe";

import "./apis.css";

type Result = { ok: boolean; status: number; ms: number; bytes: number; preview: string; error?: string };

export function ApisClient() {
  const [probes, setProbes] = useState<Record<string, Probe>>({});
  const [busy, setBusy] = useState(true);
  const [when, setWhen] = useState("");
  const [up, setUp] = useState(0);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [tried, setTried] = useState<Record<string, Result>>({});
  const [trying, setTrying] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState("");

  const sweep = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/free?t=${Date.now()}`);
      const body = (await response.json()) as { ok: boolean; when?: string; up?: number; results?: Probe[] };
      if (body.ok && body.results) {
        setProbes(Object.fromEntries(body.results.map((row) => [row.id, row])));
        setUp(body.up ?? 0);
        setWhen(body.when ?? new Date().toISOString());
      }
    } catch {
      /* the panel simply stays without numbers; the catalogue is still readable */
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void sweep();
  }, [sweep]);

  const tryIt = async (api: FreeApi) => {
    setTrying((state) => ({ ...state, [api.id]: true }));
    try {
      const value = typed[api.id] ?? api.param?.sample ?? "";
      const response = await fetch(`/api/free?id=${api.id}&q=${encodeURIComponent(value)}`);
      const body = (await response.json()) as Result;
      setTried((state) => ({ ...state, [api.id]: body }));
      setProbes((state) => ({ ...state, [api.id]: { ...(state[api.id] ?? { id: api.id, bytes: 0, preview: "" }), ...body } as Probe }));
    } catch {
      setTried((state) => ({ ...state, [api.id]: { ok: false, status: 0, ms: 0, bytes: 0, preview: "", error: "the request failed" } }));
    } finally {
      setTrying((state) => ({ ...state, [api.id]: false }));
    }
  };

  const needle = filter.trim().toLowerCase();
  const visible = needle
    ? APIS.filter((api) => `${api.name} ${api.what} ${api.access} ${api.catch ?? ""} ${api.category}`.toLowerCase().includes(needle))
    : APIS;

  return (
    <div className="ap">
      <header className="ap-head">
        <p className="ap-kicker">Live · free APIs, called in front of you</p>
        <h1>Free APIs, measured</h1>
        <p className="ap-lede">
          Every list of “20 free APIs” is copied from the one before it, and by the time you read it three of the twenty want a key and one
          is gone. So this page does not repeat a list: it calls all {APIS.length} of them, and prints the status, the milliseconds and a
          piece of the answer next to each name. No account, no key, nothing stored.
        </p>
        <div className="ap-bar">
          <div className="ap-search">
            <Icons.search />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter — weather, papers, MAD, security…"
              aria-label="Filter the catalogue"
              spellCheck={false}
            />
          </div>
          <button type="button" className="ap-sweep" onClick={() => void sweep()} disabled={busy}>
            <Icons.radar /> {busy ? "Testing…" : "Test again"}
          </button>
        </div>
        <p className="ap-stamp">
          {busy ? "Calling every API now…" : `${up} of ${APIS.length} answered`}
          {when && !busy ? ` · measured ${new Date(when).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" })}` : ""}
          {" · "}
          <a href="https://github.com/HackerNews/API">Hacker News API</a> included — it is what /news is built on.
        </p>
      </header>

      {CATEGORIES.map((category) => {
        const rows = visible.filter((api) => api.category === category.id);
        if (!rows.length) return null;
        return (
          <section key={category.id} className="ap-group">
            <div className="ap-group-head">
              <h2>{category.label}</h2>
              <p>{category.line}</p>
            </div>
            <div className="ap-grid">
              {rows.map((api) => {
                const state = probes[api.id];
                const result = tried[api.id];
                return (
                  <article key={api.id} className="ap-card" data-state={busy && !state ? "wait" : state?.ok ? "up" : state ? "down" : "wait"}>
                    <div className="ap-card-top">
                      <span className="ap-dot" />
                      <a href={api.docs} target="_blank" rel="noreferrer" className="ap-name">
                        {api.name} <span aria-hidden>↗</span>
                      </a>
                      <span className="ap-ms">{state ? (state.ok ? `${state.ms} ms` : state.status ? `${state.status}` : "—") : "…"}</span>
                    </div>
                    <p className="ap-what">{api.what}</p>
                    <p className="ap-access">
                      <Icons.bolt /> {api.access}
                    </p>
                    {api.catch ? (
                      <p className="ap-catch">
                        <strong>Catch:</strong> {api.catch}
                      </p>
                    ) : null}

                    {api.param ? (
                      <div className="ap-try">
                        <input
                          value={typed[api.id] ?? api.param.sample}
                          onChange={(event) => setTyped((state) => ({ ...state, [api.id]: event.target.value }))}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void tryIt(api);
                          }}
                          placeholder={api.param.placeholder}
                          aria-label={`${api.param.label} for ${api.name}`}
                          spellCheck={false}
                        />
                        <button type="button" onClick={() => void tryIt(api)} disabled={trying[api.id]}>
                          {trying[api.id] ? "…" : "Try"}
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="ap-try-one" onClick={() => void tryIt(api)} disabled={trying[api.id]}>
                        {trying[api.id] ? "…" : "Call it"}
                      </button>
                    )}

                    {result ? (
                      <pre className="ap-out" data-ok={result.ok ? "1" : undefined}>
                        {result.ok ? result.preview.slice(0, 400) : result.error ?? `HTTP ${result.status}`}
                      </pre>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      <section className="ap-group ap-gone">
        <div className="ap-group-head">
          <h2>Gone, or no longer free</h2>
          <p>Measured on 2026-10-28. These are the rows of the circulating lists that do not survive being called.</p>
        </div>
        <ul>
          {GONE.map((row) => (
            <li key={row.name}>
              <strong>{row.name}</strong>
              <span className="ap-verdict">{row.verdict}</span>
              <p>{row.what}</p>
              <p className="ap-measured">{row.measured}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="ap-foot">
        <p>
          The catalogue lives in <code>src/apis/catalog.ts</code> — one typed list, so a name on this page cannot exist without an endpoint
          behind it. The calls happen in <code>/api/free</code>, which is not an open proxy: the id is looked up, the parameter is encoded
          into a fixed template, and every host is one this site chose.
        </p>
      </footer>
    </div>
  );
}
