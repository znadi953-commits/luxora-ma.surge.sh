"use client";

/* The code menu — the box a person types in, and the list that answers a slash.
 *
 * Typing "/" opens the twelve codes with what each one actually does; the arrow keys move, Enter picks,
 * Escape closes. Picking one writes "/brief " into the box and the menu closes, so the code is in the
 * message the person sends — nothing is sent behind their back. The pill under the box shows the code
 * that is in force, and its × takes it off.
 *
 * The glyphs are drawn here, in code, one path each: no icon font, no image, and they inherit the
 * colour of the code, so the list reads at a glance on a phone.
 */

import { CODES, findCode, readCode, type Code } from "@/agent/codes";

/** What is being typed after the slash, or null when the box does not start with a code. */
export function paletteQuery(text: string): string | null {
  const match = /^\/([a-z0-9-]*)$/i.exec(text);
  return match ? match[1].toLowerCase() : null;
}

/** The codes that answer what is typed: by id first, then by label, then by what it does. */
export function menuMatches(query: string): Code[] {
  if (!query) return CODES;
  const exact = CODES.filter((code) => code.id.startsWith(query));
  if (exact.length) return exact;
  const named = CODES.filter((code) => code.label.toLowerCase().startsWith(query));
  if (named.length) return named;
  return CODES.filter((code) => `${code.line} ${code.badge}`.toLowerCase().includes(query));
}

/** The code in force in this message, if any — what the pill says. */
export function codeInForce(text: string): Code | null {
  return readCode(text).code;
}

/** Take the code off again, without touching the rest of the sentence. */
export function withoutCode(text: string): string {
  const match = /^\s*\/([a-z][a-z0-9-]*)\b\s*/i.exec(text);
  if (!match || !findCode(match[1])) return text;
  return text.slice(match[0].length);
}

function Glyph({ id }: { id: string }) {
  const paths: Record<string, string> = {
    brief: "M3 12h18M3 6h12M3 18h8",
    deep: "M12 3v6m0 6v6M3 12h6m6 0h6M7.5 7.5l3 3m3 3 3 3m0-9-3 3m-3 3-3 3",
    pitch: "M4 10v4l3 .5L18 19V5L7 9.5 4 10Zm3 .5v4",
    devil: "M12 4 4 20h16L12 4Zm0 6v5m0 2v.5",
    compare: "M4 5h16M4 5v14m0 0h16M9 5v14M15 5v14",
    scout: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l4 2",
    build: "M4 20l4-1 10-10-3-3L5 16l-1 4Zm10-13 2-2 3 3-2 2",
    sources: "M10 13a4 4 0 0 1 0-5l2-2a4 4 0 0 1 5 6l-1 1M14 11a4 4 0 0 1 0 5l-2 2a4 4 0 0 1-5-6l1-1",
    eli5: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11v2h6v-2a6 6 0 0 0-3-11Z",
    teach: "M4 6h7v13H4V6Zm9 0h7v13h-7V6ZM4 6l8-3 8 3",
    check: "M4 12.5 9 17.5 20 6.5",
    ghost: "M6 20V9a6 6 0 0 1 12 0v11l-3-2-3 2-3-2-3 2Zm3-9h.01M15 11h.01",
  };
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[id] ?? "M12 4v16M4 12h16"} />
    </svg>
  );
}

/** The floating list, above the textarea. */
export function CodeMenu({ options, index, onPick, onHover }: { options: Code[]; index: number; onPick: (code: Code) => void; onHover: (next: number) => void }) {
  if (!options.length) return null;
  return (
    <div className="zn-code-menu" role="listbox" aria-label="Codes de l'agent">
      <div className="zn-code-menu-head">
        <span>Un code pour ce tour</span>
        <span className="zn-code-menu-keys">↑↓ puis Entrée</span>
      </div>
      {options.map((code, position) => (
        <button
          key={code.id}
          type="button"
          role="option"
          aria-selected={position === index}
          className={`zn-code-row ${position === index ? "is-on" : ""}`}
          style={{ ["--code" as string]: `var(--code-${code.tone})` }}
          onMouseEnter={() => onHover(position)}
          onMouseDown={(event) => {
            /* mouse-down, not click: the textarea must not lose the caret before we write into it */
            event.preventDefault();
            onPick(code);
          }}
        >
          <span className="zn-code-glyph">
            <Glyph id={code.id} />
          </span>
          <b>/{code.id}</b>
          <em>{code.line}</em>
          <span className="zn-code-badge">{code.badge}</span>
        </button>
      ))}
    </div>
  );
}

/** The pill inside the box: the code that is armed, and the way to disarm it. */
export function CodePill({ code, onClear }: { code: Code; onClear: () => void }) {
  return (
    <div className={`zn-code-pill tone-${code.tone}`}>
      <span className="zn-code-glyph">
        <Glyph id={code.id} />
      </span>
      <b>/{code.id}</b>
      <span className="zn-code-pill-line">{code.badge}</span>
      <button type="button" onClick={onClear} aria-label={`Retirer le code ${code.id}`} title="Retirer le code">
        ×
      </button>
    </div>
  );
}

/** The row of codes under an empty box: the whole list, one click away, no typing required. */
export function CodeStrip({ onPick }: { onPick: (code: Code) => void }) {
  return (
    <div className="zn-code-strip" aria-label="Les douze codes">
      <span className="zn-code-strip-label">Codes</span>
      {CODES.map((code) => (
        <button
          key={code.id}
          type="button"
          className={`zn-code-chip tone-${code.tone}`}
          title={`${code.line} — ${code.badge}`}
          onClick={() => onPick(code)}
        >
          <Glyph id={code.id} />
          /{code.id}
        </button>
      ))}
    </div>
  );
}
