"use client";

import { useMemo, useRef, useState } from "react";

/* Claude Sheets / Whiteboards / Data (Anthropic, nov. 2026) — version Zin :
   le modèle écrit une clôture ```sheet, ```board ou ```chart, et l'app la rend
   interactive : cellules modifiables avec formules, notes déplaçables,
   graphique SVG. Tout vit dans le navigateur de l'utilisateur. */

/* ── Sheet ─────────────────────────────────────────────────────────── */

function parseSheet(code: string): string[][] {
  const trimmed = code.trim();
  if (trimmed.startsWith("[")) {
    try {
      const rows = JSON.parse(trimmed) as unknown[][];
      if (Array.isArray(rows)) return rows.map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? "")) : [String(row ?? "")]));
    } catch {
      /* pas du JSON, on lit en CSV */
    }
  }
  return trimmed
    .split(/\r?\n/)
    .filter((line) => line.trim().length)
    .map((line) => line.split(/\t|;/).length > 1 || line.includes(",") ? line.split(/\t|;|,/).map((cell) => cell.trim()) : [line.trim()]);
}

const colName = (index: number) => String.fromCharCode(65 + index);

function computeGrid(grid: string[][]): string[][] {
  const rows = grid.length;
  const cols = Math.max(1, ...grid.map((row) => row.length));
  const memo = new Map<string, number | string>();
  const numeric = (r: number, c: number, seen: Set<string>): number => {
    const key = `${r}:${c}`;
    if (seen.has(key)) return 0;
    seen.add(key);
    const raw = (grid[r]?.[c] ?? "").trim();
    if (!raw) return 0;
    if (!raw.startsWith("=")) {
      const value = Number(raw.replace(/\s|€|MAD|%/gi, ""));
      return Number.isFinite(value) ? value : 0;
    }
    let expr = raw.slice(1).toUpperCase();
    expr = expr.replace(/(SUM|AVG|AVERAGE|MIN|MAX)\(([A-Z])(\d+):([A-Z])(\d+)\)/g, (_m, fn: string, c1: string, r1: string, c2: string, r2: string) => {
      const values: number[] = [];
      for (let rr = Number(r1) - 1; rr <= Number(r2) - 1; rr++)
        for (let cc = c1.charCodeAt(0) - 65; cc <= c2.charCodeAt(0) - 65; cc++) values.push(numeric(rr, cc, new Set(seen)));
      if (!values.length) return "0";
      if (fn === "SUM") return String(values.reduce((a, b) => a + b, 0));
      if (fn === "MIN") return String(Math.min(...values));
      if (fn === "MAX") return String(Math.max(...values));
      return String(values.reduce((a, b) => a + b, 0) / values.length);
    });
    expr = expr.replace(/([A-Z])(\d+)/g, (_m, col: string, row: string) => String(numeric(Number(row) - 1, col.charCodeAt(0) - 65, new Set(seen))));
    if (!/^[0-9+\-*/().\s%]+$/.test(expr)) return NaN;
    try {
      const value = Function(`"use strict"; return (${expr})`)() as number;
      return Number.isFinite(value) ? value : NaN;
    } catch {
      return NaN;
    }
  };
  const out: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const line: string[] = [];
    for (let c = 0; c < cols; c++) {
      const raw = grid[r]?.[c] ?? "";
      if (!raw.trim().startsWith("=")) line.push(raw);
      else {
        const value = numeric(r, c, new Set());
        line.push(Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "#ERR");
      }
    }
    memo.clear();
    out.push(line);
  }
  return out;
}

export function SheetBlock({ code }: { code: string }) {
  const [grid, setGrid] = useState<string[][]>(() => parseSheet(code));
  const [editing, setEditing] = useState<string>("");
  const shown = useMemo(() => computeGrid(grid), [grid]);
  const cols = Math.max(1, ...grid.map((row) => row.length));

  const setCell = (r: number, c: number, value: string) =>
    setGrid((prev) => prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row)));
  const addRow = () => setGrid((prev) => [...prev, Array(cols).fill("")]);
  const addCol = () => setGrid((prev) => prev.map((row) => [...row, ""]));
  const exportCsv = () => {
    const csv = shown.map((row) => row.map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "zin-sheet.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="zpb-card">
      <div className="zpb-bar">
        <b>📊 Sheet Zin</b>
        <span className="zpb-hint">Cliquez une cellule pour l&apos;éditer — formules : =SUM(A1:A5), =A1*B1…</span>
        <span className="zpb-spacer" />
        <button type="button" className="rt-btn rt-btn--sm" onClick={addRow}>+ Ligne</button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={addCol}>+ Colonne</button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={exportCsv}>⬇ CSV</button>
      </div>
      <div className="zpb-scroll">
        <table className="zpb-table">
          <thead>
            <tr>
              <th aria-hidden />
              {Array.from({ length: cols }, (_, c) => (
                <th key={c}>{colName(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, r) => (
              <tr key={r}>
                <th aria-hidden>{r + 1}</th>
                {Array.from({ length: cols }, (_, c) => {
                  const key = `${r}:${c}`;
                  return (
                    <td key={c}>
                      {editing === key ? (
                        <input
                          autoFocus
                          defaultValue={row[c] ?? ""}
                          aria-label={`Cellule ${colName(c)}${r + 1}`}
                          onBlur={(event) => {
                            setCell(r, c, event.target.value);
                            setEditing("");
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
                          }}
                        />
                      ) : (
                        <button type="button" className="zpb-cell" onClick={() => setEditing(key)} title={row[c]?.startsWith("=") ? row[c] : undefined}>
                          {shown[r]?.[c] || " "}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Whiteboard ────────────────────────────────────────────────────── */

type Note = { id: number; text: string; color: string; x: number; y: number };
const NOTE_COLORS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#fed7aa", "#e9d5ff"];

function parseBoard(code: string): Note[] {
  const trimmed = code.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { notes?: { text?: string; color?: string }[] };
      if (Array.isArray(parsed.notes))
        return parsed.notes.map((note, i) => ({
          id: i + 1,
          text: String(note.text ?? ""),
          color: note.color ?? NOTE_COLORS[i % NOTE_COLORS.length]!,
          x: 4 + (i % 3) * 32,
          y: 6 + Math.floor(i / 3) * 30,
        }));
    } catch {
      /* lignes libres ci-dessous */
    }
  }
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .map((text, i) => ({ id: i + 1, text, color: NOTE_COLORS[i % NOTE_COLORS.length]!, x: 4 + (i % 3) * 32, y: 6 + Math.floor(i / 3) * 30 }));
}

const boardKey = (code: string) => {
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) | 0;
  return `zin-board-${hash}`;
};

export function BoardBlock({ code }: { code: string }) {
  const storageKey = boardKey(code);
  const [notes, setNotes] = useState<Note[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved) as Note[];
    } catch {
      /* stockage indisponible */
    }
    return parseBoard(code);
  });
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  const save = (next: Note[]) => {
    setNotes(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* stockage indisponible */
    }
  };

  return (
    <div className="zpb-card">
      <div className="zpb-bar">
        <b>🧠 Whiteboard Zin</b>
        <span className="zpb-hint">Glissez les notes, cliquez le texte pour l&apos;éditer — tout est gardé sur cet appareil.</span>
        <span className="zpb-spacer" />
        <button
          type="button"
          className="rt-btn rt-btn--sm"
          onClick={() => save([...notes, { id: Date.now(), text: "Nouvelle idée…", color: NOTE_COLORS[notes.length % NOTE_COLORS.length]!, x: 8, y: 10 }])}
        >
          + Note
        </button>
      </div>
      <div
        className="zpb-board"
        ref={boardRef}
        onPointerMove={(event) => {
          if (!drag.current || !boardRef.current) return;
          const rect = boardRef.current.getBoundingClientRect();
          const x = Math.min(88, Math.max(0, ((event.clientX - rect.left - drag.current.dx) / rect.width) * 100));
          const y = Math.min(84, Math.max(0, ((event.clientY - rect.top - drag.current.dy) / rect.height) * 100));
          setNotes((prev) => prev.map((note) => (note.id === drag.current!.id ? { ...note, x, y } : note)));
        }}
        onPointerUp={() => {
          if (drag.current) save(notes);
          drag.current = null;
        }}
      >
        {notes.map((note) => (
          <div
            key={note.id}
            className="zpb-note"
            style={{ background: note.color, left: `${note.x}%`, top: `${note.y}%` }}
            onPointerDown={(event) => {
              const rect = boardRef.current!.getBoundingClientRect();
              drag.current = { id: note.id, dx: event.clientX - rect.left - (note.x / 100) * rect.width, dy: event.clientY - rect.top - (note.y / 100) * rect.height };
            }}
          >
            <textarea
              value={note.text}
              aria-label="Note"
              onPointerDown={(event) => event.stopPropagation()}
              onChange={(event) => save(notes.map((item) => (item.id === note.id ? { ...item, text: event.target.value } : item)))}
            />
            <button type="button" className="zpb-note-x" aria-label="Supprimer la note" onClick={() => save(notes.filter((item) => item.id !== note.id))}>
              ×
            </button>
          </div>
        ))}
        {!notes.length ? <p className="zpb-empty">Board vide — ajoutez une note. 🧠</p> : null}
      </div>
    </div>
  );
}

/* ── Data (graphique) ──────────────────────────────────────────────── */

type ChartData = { title?: string; type?: "bar" | "line"; labels?: string[]; series?: { name?: string; data?: number[]; color?: string }[] };
const SERIES_COLORS = ["#5e9c46", "#2563eb", "#e14eda", "#f59e0b", "#0ea5e9"];

export function ChartBlock({ code }: { code: string }) {
  const data = useMemo<ChartData | null>(() => {
    try {
      return JSON.parse(code.trim()) as ChartData;
    } catch {
      return null;
    }
  }, [code]);
  if (!data?.series?.length) return null;
  const labels = data.labels ?? data.series[0]!.data!.map((_, i) => String(i + 1));
  const all = data.series.flatMap((serie) => serie.data ?? []);
  const max = Math.max(...all, 1);
  const width = 640;
  const height = 240;
  const step = width / Math.max(1, labels.length);

  return (
    <div className="zpb-card">
      <div className="zpb-bar">
        <b>📈 {data.title ?? "Data Zin"}</b>
        <span className="zpb-hint">{data.series.map((serie, i) => `${serie.name ?? `Série ${i + 1}`}`).join(" · ")}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height + 28}`} className="zpb-chart" role="img" aria-label={data.title ?? "Graphique"}>
        {[0.25, 0.5, 0.75, 1].map((fraction) => (
          <line key={fraction} x1="0" x2={width} y1={height * (1 - fraction)} y2={height * (1 - fraction)} stroke="rgba(15,23,42,.08)" />
        ))}
        {data.type === "line"
          ? data.series.map((serie, si) => (
              <polyline
                key={si}
                fill="none"
                stroke={serie.color ?? SERIES_COLORS[si % SERIES_COLORS.length]}
                strokeWidth="2.5"
                points={(serie.data ?? []).map((value, i) => `${i * step + step / 2},${height - (value / max) * (height - 12)}`).join(" ")}
              />
            ))
          : data.series.map((serie, si) =>
              (serie.data ?? []).map((value, i) => {
                const barWidth = Math.min(38, step / (data.series!.length + 0.6));
                const x = i * step + step / 2 - (data.series!.length * barWidth) / 2 + si * barWidth;
                const barHeight = (value / max) * (height - 12);
                return <rect key={`${si}-${i}`} x={x} y={height - barHeight} width={barWidth - 3} height={barHeight} rx="4" fill={serie.color ?? SERIES_COLORS[si % SERIES_COLORS.length]} />;
              }),
            )}
        {labels.map((label, i) => (
          <text key={i} x={i * step + step / 2} y={height + 20} textAnchor="middle" fontSize="11" fill="#64748b">
            {label}
          </text>
        ))}
      </svg>
    </div>
  );
}
