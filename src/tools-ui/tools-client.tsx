"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { Icons } from "@/app-shell/icons";
import { KIT, TOOLS, type ToolInfo } from "@/tools/catalog";
import { groupGlyph, kitGlyph, toolGlyph } from "@/ui/glyph-map";
import type { IconName } from "@/app-shell/icons";
import { PathFlow } from "@/visual/path-flow";
import type { Line, KitItem } from "@/tools/types";

/* Linux Tools — one terminal over every tool: 7 commands that run here for free, and the local
   kit of KIT.length projects (ComfyUI, LocalAI, Metasploit, FMOD for Godot…) with what each one
   needs. The count is read from the catalogue, never typed. */

type Row =
  | Line
  | { k: "echo"; text: string }
  | { k: "foot"; text: string };

const GROUPS: ToolInfo["group"][] = ["Recon", "Web", "Network", "Media", "Local"];
const HISTORY_KEY = "zin.tools.history";
const WELCOME: Row[] = [
  { k: "title", text: "Zin Linux Tools 2.0 — free, no keys, no install" },
  { k: "sub", text: `${TOOLS.length} commands hosted here · ${KIT.length} local projects in the kit · every run is a normal public request.` },
  { k: "sep" },
  { k: "text", text: "Type help to see the commands, ls to list the tools, or pick one on the left." },
  { k: "text", text: "Example:  sherlock nadihot   ·   domain vercel.com   ·   http https://github.com" },
];

const EXAMPLES = ["help", "ls", "sherlock nadihot", "domain vercel.com", "crawl https://news.ycombinator.com", "http https://github.com", "host example.com", "kit comfyui"];

const SAMPLE_SCRIPT = `// open-interpreter style: write JavaScript, press Run.
// It runs in a sandboxed frame — no network, no files, no cookies.
const posts = [
  { title: "Sahara, five surprises", views: 12_400 },
  { title: "Why riads stay cool", views: 8_100 },
  { title: "Couscous, 60 seconds", views: 21_000 },
];

const total = posts.reduce((sum, post) => sum + post.views, 0);
console.log("Total views:", total.toLocaleString("en-US"));
console.table(posts.map((post) => ({
  title: post.title,
  share: Math.round((post.views / total) * 100) + "%",
})));`;

function LineView({ row }: { row: Row }) {
  if (row.k === "echo") {
    return (
      <div className="lx-line lx-echo">
        <span className="lx-prompt-mark">zin@tools:~$</span> {row.text}
      </div>
    );
  }
  if (row.k === "foot") return <div className="lx-line lx-foot">{row.text}</div>;
  if (row.k === "sep") return <div className="lx-sep" />;
  if (row.k === "kv") {
    return (
      <div className="lx-line lx-kv">
        <span className="lx-key">{row.key}</span>
        {row.href ? (
          <a href={row.href} target="_blank" rel="noreferrer noopener">
            {row.value}
          </a>
        ) : (
          <span className="lx-val">{row.value}</span>
        )}
      </div>
    );
  }
  if (row.k === "link") {
    return (
      <div className="lx-line">
        <a className="lx-link" href={row.href} target="_blank" rel="noreferrer noopener">
          {row.text}
        </a>
      </div>
    );
  }
  if (row.k === "image") {
    return (
      <div className="lx-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lx-thumb" src={row.src} alt={row.alt ?? ""} loading="lazy" referrerPolicy="no-referrer" />
      </div>
    );
  }
  return <div className={`lx-line lx-${row.k}`}>{row.text}</div>;
}

/* The two ends of each tool's path. The middle tile is never typed here: it is toolGlyph(tool), the
   same mark the card already wears, so a tool can never look like two different things. */
const PATH_ENDS: Record<string, [IconName, IconName]> = {
  sherlock: ["user", "file"],
  domain: ["globe", "file"],
  crawl: ["globe", "file"],
  http: ["globe", "terminal"],
  media: ["film", "file"],
  host: ["terminal", "check"],
  run: ["code", "terminal"],
  kit: ["toolbox", "terminal"],
};

function ToolCard({ tool, onRun }: { tool: ToolInfo; onRun: (cmd: string) => void }) {
  /* the mark is looked up, never typed: src/ui/glyph-map.ts decides it from the tool itself */
  const Mark = Icons[toolGlyph(tool)];
  return (
    <button type="button" className="lx-card" data-group={tool.group} onClick={() => onRun(tool.id === "run" ? "run" : tool.sample)} title={tool.blurb}>
      <span className="lx-card-top">
        <span className="lx-card-glyph" aria-hidden>
          <Mark />
        </span>
        <code>{tool.id}</code>
        <span className="lx-card-src">{tool.source.split(" / ")[0]}</span>
      </span>
      <strong>{tool.name}</strong>
      <small>{tool.blurb}</small>
      <PathFlow
        inline
        steps={[
          { icon: PATH_ENDS[tool.id]?.[0] ?? "arrow", label: tool.flow[0] },
          { icon: toolGlyph(tool), label: tool.flow[1] },
          { icon: PATH_ENDS[tool.id]?.[1] ?? "check", label: tool.flow[2] },
        ]}
      />
    </button>
  );
}

const HAS_ICON = (name: string) => name in Icons;

function KitCard({ item }: { item: KitItem }) {
  const Mark = Icons[kitGlyph(item, HAS_ICON)] ?? Icons.wrench;
  return (
    <details className="lx-kit">
      <summary>
        <span className="lx-kit-mark" aria-hidden>
          <Mark />
        </span>
        <span>
          <strong>{item.name}</strong>
          <small>{item.what}</small>
        </span>
        <span className="lx-kit-runs">{item.runs}</span>
      </summary>
      <div className="lx-kit-body">
        <div className="lx-kit-row">
          <span>Needs</span>
          <p>{item.needs}</p>
        </div>
        <div className="lx-kit-row">
          <span>Install</span>
          <pre>{item.install}</pre>
        </div>
        <div className="lx-kit-actions">
          <a href={item.repo} target="_blank" rel="noreferrer noopener" className="zn-btn zn-btn-sm">
            <Icons.globe /> Repository
          </a>
          {item.inside ? (
            <Link href={item.inside.href} className="zn-btn zn-btn-sm zn-btn-primary">
              {item.inside.label} <Icons.arrow />
            </Link>
          ) : null}
        </div>
      </div>
    </details>
  );
}

/** The open-interpreter style playground: code runs in a sandboxed frame, output comes back here. */
function Sandbox({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState(SAMPLE_SCRIPT);
  const [out, setOut] = useState<{ kind: string; text: string }[]>([]);
  const [srcDoc, setSrcDoc] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (frame.current && event.source !== frame.current.contentWindow) return;
      const data = event.data as { zinRun?: string; text?: string };
      if (!data || typeof data.zinRun !== "string") return;
      if (data.zinRun === "done") return;
      setOut((rows) => [...rows, { kind: data.zinRun ?? "out", text: data.text ?? "" }]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const run = useCallback(() => {
    setOut([]);
    const safe = code.replace(/<\/script/gi, "<\\/script");
    setSrcDoc(`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:12px ui-monospace,monospace;color:#0a0a0b;background:#fff}</style></head><body><script>
const send=(kind,args)=>{try{parent.postMessage({zinRun:kind,text:args.join(' ')},'*')}catch(e){}};
const show=(value)=>{if(typeof value==='string')return value;try{return JSON.stringify(value)}catch(e){return String(value)}};
['log','info','debug'].forEach((k)=>{console[k]=(...a)=>send('out',a.map(show))});
console.warn=(...a)=>send('warn',a.map(show));
console.error=(...a)=>send('err',a.map(show));
console.table=(rows)=>{try{send('out',[JSON.stringify(rows,null,1)])}catch(e){send('err',['table failed'])}};
window.onerror=(m)=>{send('err',[String(m)]);};
try{
${safe}
}catch(e){send('err',[e && e.message ? e.message : String(e)]);}
send('done',[]);
<\/script></body></html>`);
  }, [code]);

  return (
    <div className="lx-sandbox">
      <div className="lx-sandbox-head">
        <strong>Script runner</strong>
        <span className="lx-faint">sandboxed frame · no network, no files</span>
        <span className="lx-grow" />
        <button type="button" className="zn-btn zn-btn-sm zn-btn-primary" onClick={run}>
          Run ▶
        </button>
        <button type="button" className="zn-btn zn-btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="lx-sandbox-grid">
        <textarea
          className="lx-code"
          spellCheck={false}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              run();
            }
          }}
        />
        <div className="lx-console">
          {out.length === 0 ? <span className="lx-faint">Press Run (⌘/Ctrl + Enter) — the output appears here.</span> : null}
          {out.map((row, index) => (
            <div key={`${index}-${row.kind}`} className={`lx-line lx-${row.kind}`}>
              {row.text}
            </div>
          ))}
        </div>
      </div>
      <iframe ref={frame} className="lx-frame" srcDoc={srcDoc} sandbox="allow-scripts" title="Script sandbox" />
    </div>
  );
}

export function ToolsClient() {
  const [rows, setRows] = useState<Row[]>(WELCOME);
  const [cmd, setCmd] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [tab, setTab] = useState<"terminal" | "kit">("terminal");
  const [sandbox, setSandbox] = useState(false);
  const outRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]") as string[];
      if (Array.isArray(saved)) setHistory(saved.slice(-40));
    } catch {
      /* nothing saved */
    }
  }, []);

  useEffect(() => {
    const node = outRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [rows]);

  const push = useCallback((next: Row[]) => setRows((current) => [...current, ...next]), []);

  const run = useCallback(
    async (value: string) => {
      const command = value.trim();
      if (!command || busy) return;
      setCmd("");
      setCursor(-1);
      setHistory((current) => {
        const next = [...current.filter((item) => item !== command), command].slice(-40);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          /* full */
        }
        return next;
      });
      push([{ k: "echo", text: command }]);

      if (command === "clear" || command.startsWith("clear")) {
        setRows([]);
        return;
      }
      if (command === "run" || command === "js" || command === "interpreter") {
        setSandbox(true);
        push([{ k: "ok", text: "Script runner opened below." }]);
        return;
      }

      setBusy(true);
      try {
        const response = await fetch("/api/tools", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ cmd: command }),
        });
        const data = (await response.json().catch(() => ({}))) as { run?: { lines: Line[]; ms: number; title: string }; error?: string; left?: number };
        if (!response.ok || !data.run) {
          push([{ k: "err", text: data.error ?? "That command did not run. Try again." }]);
        } else {
          const lines = data.run.lines ?? [];
          push(lines);
          if (lines.length) {
            const seconds = (data.run.ms / 1000).toFixed(1);
            push([{ k: "foot", text: `— ${data.run.title} · ${seconds} s${typeof data.left === "number" ? ` · ${data.left} runs left this 10 min` : ""}` }]);
          }
        }
      } catch {
        push([{ k: "err", text: "The network dropped that run. Try again." }]);
      } finally {
        setBusy(false);
        inputRef.current?.focus();
      }
    },
    [busy, push],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(cmd);
  };

  const recall = (direction: -1 | 1) => {
    if (!history.length) return;
    const next = direction === -1 ? Math.min(cursor + 1, history.length - 1) : Math.max(cursor - 1, -1);
    setCursor(next);
    setCmd(next === -1 ? "" : history[history.length - 1 - next]);
  };

  const copy = async () => {
    const text = rows
      .map((row) => (row.k === "sep" ? "—".repeat(30) : row.k === "kv" ? `${row.key} ${row.value}` : "text" in row ? row.text : ""))
      .join("\n");
    await navigator.clipboard?.writeText(text).catch(() => null);
  };

  return (
    <main className="lx-page">
      <div className="lx-head">
        <div>
          <h1 className="zn-h1" style={{ marginBottom: 4 }}>
            Linux Tools
          </h1>
          <p className="zn-sub" style={{ margin: 0 }}>
            The toolbox the terminal would give you — <strong>sherlock</strong>, <strong>spiderfoot</strong>, <strong>scrapy</strong>, <strong>yt-dlp</strong>, <strong>nmap</strong>, <strong>wireshark</strong> and open-interpreter — as one page.
            Free, already installed, nothing to configure.
          </p>
          {/* La page annonçait « free » et laissait taper : chaque commande répondait « Sign in to
              continue. » — `/api/tools` demande une session (401 sans compte). Le dire ici, avant la
              frappe, plutôt que de laisser la personne le découvrir en tapant `help`. */}
          <p className="lx-honest">
            Reading this page is free. <strong>Running a command needs an account</strong> — the commands call this site&apos;s own API,
            which asks for a session, so without one the box answers <em>“Sign in to continue.”</em>{" "}
            <Link href="/login?next=%2Ftools">Sign in</Link> · or read the eight tools and the kit below without one.
          </p>
        </div>
        <div className="lx-head-side">
          <span className="zn-badge zn-badge-accent">Free</span>
          <span className="zn-badge">{TOOLS.length} commands</span>
          <span className="zn-badge">{KIT.length} in the kit</span>
          <Link className="zn-btn zn-btn-ghost zn-btn-sm" href="/rea">
            <Icons.chip /> RE lab
          </Link>
        </div>
      </div>

      <div className="lx-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "terminal"} onClick={() => setTab("terminal")}>
          <Icons.terminal /> Terminal
        </button>
        <button type="button" role="tab" aria-selected={tab === "kit"} onClick={() => setTab("kit")}>
          <Icons.clip /> Local kit
        </button>
      </div>

      {tab === "terminal" ? (
        <div className="lx-body">
          <aside className="lx-side">
            {GROUPS.map((group) => {
              const items = TOOLS.filter((tool) => tool.group === group);
              if (!items.length) return null;
              return (
                <div key={group} className="lx-group">
                  <div className="lx-group-title">
                    {(() => {
                      const Mark = Icons[groupGlyph(group)];
                      return <Mark />;
                    })()}
                    {group}
                  </div>
                  {items.map((tool) => (
                    <ToolCard key={tool.id} tool={tool} onRun={(value) => void run(value)} />
                  ))}
                </div>
              );
            })}
            <Link href="#kit" className="lx-side-link" onClick={() => setTab("kit")}>
              <Icons.arrow /> {KIT.length} projects that need your own machine
            </Link>
          </aside>

          <section className="lx-main">
            <div className="lx-term">
              <div className="lx-term-bar">
                <span className="lx-dots" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
                <span className="lx-term-title">zin@tools — {busy ? "running…" : "ready"}</span>
                <span className="lx-grow" />
                <button type="button" className="lx-term-btn" onClick={() => void copy()} title="Copy the output">
                  Copy
                </button>
                <button type="button" className="lx-term-btn" onClick={() => setRows([])} title="Clear">
                  Clear
                </button>
              </div>

              <div className="lx-out" ref={outRef} aria-live="polite">
                {rows.map((row, index) => (
                  <LineView key={index} row={row} />
                ))}
                {busy ? <div className="lx-line lx-dim">working…</div> : null}
              </div>

              <form className="lx-prompt" onSubmit={submit}>
                <span className="lx-prompt-mark">zin@tools:~$</span>
                <input
                  ref={inputRef}
                  className="lx-input"
                  value={cmd}
                  onChange={(event) => setCmd(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      recall(-1);
                    } else if (event.key === "ArrowDown") {
                      event.preventDefault();
                      recall(1);
                    }
                  }}
                  placeholder="type a command — help, ls, sherlock <username>…"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label="Command"
                />
                <button type="submit" className="zn-btn zn-btn-primary zn-btn-sm" disabled={busy || !cmd.trim()}>
                  Run
                </button>
              </form>
            </div>

            <div className="lx-chips">
              {EXAMPLES.map((example) => (
                <button key={example} type="button" className="lx-chip" onClick={() => void run(example)} disabled={busy}>
                  {example}
                </button>
              ))}
            </div>

            {sandbox ? <Sandbox onClose={() => setSandbox(false)} /> : null}
          </section>
        </div>
      ) : (
        <section className="lx-kit-wrap" id="kit">
          <div className="lx-kit-head">
            <div>
              <h2 className="lx-h2">Local kit</h2>
              <p className="zn-sub" style={{ margin: 0 }}>
                {KIT.length} projects that need a GPU, your own machine or your own hardware. Each card has what it needs, the install line and
                the Zin page that does part of the job.
              </p>
            </div>
          </div>
          <div className="lx-kit-grid">
            {KIT.map((item) => (
              <KitCard key={item.id} item={item} />
            ))}
          </div>
          {/* where the kit can actually run: three ways, each with its real cost stated */}
          <div className="lx-where">
            <h3>Where the kit runs</h3>
            <p>
              None of these projects can run inside a free serverless function — they want a GPU, a real network stack or a 10 GB model.
              That is the truth, so here are the three places that can, with what each one costs:
            </p>
            <div className="lx-where-grid">
              <div>
                <b>Your own machine</b>
                <span>Free</span>
                <p>Fastest, and the only place a GPU tool (ComfyUI, LocalAI) makes sense. The install line on each card is the whole setup.</p>
              </div>
              <div>
                <b>GitHub Codespaces</b>
                <span>Free monthly core-hours on a personal account</span>
                <p>
                  A browser VS Code with a real Linux box behind it. This repository now carries <code>.devcontainer/</code>, so opening it in a
                  Codespace installs nmap, ffmpeg, yt-dlp, sqlmap and the Python the kit needs — no GPU tools, because a free Codespace has none.
                </p>
              </div>
              <div>
                <b>A small VPS</b>
                <span>A few dollars a month — the only paid option here</span>
                <p>For something that must stay up while your laptop is closed. Everything above installs the same way.</p>
              </div>
            </div>
            <details className="lx-where-file">
              <summary>What the Codespace installs — the file is in the repository</summary>
              <pre>{`# .devcontainer/setup.sh
sudo apt-get install -y nmap ffmpeg jq ripgrep whois dnsutils
python3 -m pip install requests rich dnspython beautifulsoup4 yt-dlp
git clone --depth 1 https://github.com/sqlmapproject/sqlmap "$HOME/sqlmap"

# not installed on purpose: ComfyUI, LocalAI, Metasploit's full stack
# they need a GPU / 10 GB of models — the cards above say so instead of pretending`}</pre>
            </details>
          </div>

          <p className="lx-note">
            Metasploit, nmap, Wireshark and SpiderFoot are for your own systems and lab only. Zin runs the passive, legal parts here — DNS,
            certificate logs, public page reads — and never scans a network from the cloud.
          </p>
        </section>
      )}
    </main>
  );
}
