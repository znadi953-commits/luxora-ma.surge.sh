"use client";

/* /brain — the library, with a search box, so the knowledge is not a claim but a page.
 *
 * Two things a person can do here:
 *   1  search it in their own language (Arabic on the left, English on the right — the same index)
 *   2  read what came back: which document, why it matched, and which page or tool it belongs to
 *
 * Everything is the real index the agent uses (`brain_search` hits the same function), not a demo. */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type Stats = { total: number; methods: number; tools: number; pages: number; words: number };
type Result = { id: string; kind: string; title: string; line: string; body: string; score: number; why: string };

const EXAMPLES: { label: string; query: string }[] = [
  { label: "Comment construire le site d’un restaurant ?", query: "Comment construire le site d’un restaurant ?" },
  { label: "Auditer la sécurité d’un site", query: "Auditer la sécurité d’un site" },
  { label: "dashboard design", query: "dashboard design" },
  { label: "Je veux une vidéo de 30 secondes", query: "Je veux une vidéo de 30 secondes" },
  { label: "seo audit", query: "seo audit" },
  { label: "Écris-moi une leçon", query: "Écris-moi une leçon sur l’investissement" },
  { label: "pricing a product", query: "pricing a product" },
  { label: "Les clients à Casablanca", query: "Les clients à Casablanca" },
];

export function BrainClient({ stats }: { stats: Stats }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState<string>("");
  const timer = useRef<number | null>(null);

  const run = useMemo(
    () => async (text: string) => {
      const clean = text.trim();
      if (!clean) {
        setResults([]);
        setAsked("");
        return;
      }
      setBusy(true);
      try {
        const response = await fetch(`/api/brain?q=${encodeURIComponent(clean)}&k=12`);
        const data = (await response.json()) as { results?: Result[] };
        setResults(data.results ?? []);
        setAsked(clean);
      } catch {
        setResults([]);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void run(query), 220);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [query, run]);

  return (
    <main className="br">
      <header className="br-hero">
        <p className="br-kicker">la bibliothèque · the library</p>
        <h1>
          Tout ce que ce studio sait, <em>au même endroit</em> — et cherchable.
        </h1>
        <p>
          L’agent ne répond pas de mémoire sur ce site : il lit d’abord ici. {stats.methods} méthodes de
          travail, {stats.tools} outils avec leur vraie signature, {stats.pages} pages — indexées en
          arabe, en français et en anglais dans le même index.
        </p>
        <div className="br-stats">
          <div>
            <b>{stats.total}</b>
            <span>document · document</span>
          </div>
          <div>
            <b>{stats.methods}</b>
            <span>méthode · method</span>
          </div>
          <div>
            <b>{stats.tools}</b>
            <span>outil · tool</span>
          </div>
          <div>
            <b>{stats.pages}</b>
            <span>page · page</span>
          </div>
          <div>
            <b>{stats.words.toLocaleString("en-US")}</b>
            <span>mots indexés · indexed words</span>
          </div>
        </div>
      </header>

      <div className="br-field">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Demandez dans n’importe quelle langue · ask in any language — comment construire le site d’un restaurant · build a landing page"
          aria-label="Search the library"
        />
        {busy ? <span className="br-busy">…</span> : null}
      </div>

      <div className="br-examples">
        {EXAMPLES.map((example) => (
          <button key={example.label} type="button" onClick={() => setQuery(example.query)}>
            {example.label}
          </button>
        ))}
      </div>

      {asked && !results.length && !busy ? (
        <p className="br-none">
          Rien dans la bibliothèque ne correspond à « {asked} ». L’agent répondra de sa connaissance générale et dira que le studio n’a pas de page pour cela.
        </p>
      ) : null}

      <div className="br-list">
        {results.map((result) => (
          <article className={`br-card br-${result.kind}`} key={result.id}>
            <button type="button" className="br-head" onClick={() => setOpen(open === result.id ? "" : result.id)}>
              <span className="br-kind">{result.kind === "method" ? "méthode" : result.kind === "tool" ? "outil" : "page"}</span>
              <span className="br-title">{result.title}</span>
              <span className="br-score">{result.score.toFixed(1)}</span>
            </button>
            <p className="br-line">{result.line}</p>
            {open === result.id ? (
              <>
                <pre className="br-body">{result.body}</pre>
                <p className="br-why">
                  matched on <b>{result.why}</b>
                  {result.kind === "page" ? (
                    <>
                      {" · "}
                      <Link href={result.id.replace("page:", "")}>open the page</Link>
                    </>
                  ) : null}
                </p>
              </>
            ) : null}
          </article>
        ))}
      </div>

      <p className="br-note">
        <b>Avec quoi cette bibliothèque est-elle nourrie ?</b> Du code lui-même :{" "}
        <code>src/skills/library.ts</code> (les méthodes), <code>src/agent/tools.ts</code> (les outils),{" "}
        <code>src/nav/sitemap.ts</code> (les pages). L’index se construit au démarrage, sans service
        externe et sans clé, donc il est testable : chaque résultat ici est exactement ce que l’agent voit
        quand il appelle <code>brain_search</code>. Ce que vous apprenez à l’agent dans la conversation
        (<code>/api/mind</code>) reste une seconde couche au-dessus, propre à chaque compte.
      </p>
    </main>
  );
}
