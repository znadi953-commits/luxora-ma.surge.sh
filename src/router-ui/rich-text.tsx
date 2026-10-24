"use client";

import { createContext, Fragment, useContext, useState, type ReactNode } from "react";

/* A small, safe Markdown subset for chat answers: fenced code, inline code,
   bold, italics, links, headings, lists, tables and quotes. Everything is built as React
   nodes — no HTML from the model is ever injected. */

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rt-pre">
      <div className="rt-pre-bar">
        <span>{lang || "text"}</span>
        <button
          type="button"
          className="rt-btn rt-btn--ghost rt-btn--sm"
          onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            });
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** Web sources of an answer by number, so its [1] citations become links. */
export const CitationContext = createContext<Record<number, string> | null>(null);

function Cite({ n }: { n: number }) {
  const sources = useContext(CitationContext);
  const url = sources?.[n];
  if (!url) return <>[{n}]</>;
  return (
    <a className="rt-cite" href={url} target="_blank" rel="noreferrer noopener" title={url}>
      {n}
    </a>
  );
}

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\((https?:\/\/[^\s)]+)\)|\[\d{1,2}\](?!\()|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const token = match[0];
    const key = `${keyBase}-${index++}`;
    if (token.startsWith("`")) out.push(<code key={key}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("**") || token.startsWith("__")) out.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("*")) out.push(<em key={key}>{token.slice(1, -1)}</em>);
    else if (/^\[\d{1,2}\]$/.test(token)) out.push(<Cite key={key} n={Number(token.slice(1, -1))} />);
    else if (token.startsWith("[")) {
      const label = token.slice(1, token.indexOf("]("));
      out.push(
        <a key={key} href={match[2]} target="_blank" rel="noreferrer noopener">
          {label}
        </a>,
      );
    } else
      out.push(
        <a key={key} href={token} target="_blank" rel="noreferrer noopener">
          {token}
        </a>,
      );
    last = start + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function withBreaks(lines: string[], keyBase: string): ReactNode[] {
  return lines.flatMap((line, index) => [
    ...(index ? [<br key={`${keyBase}-br-${index}`} />] : []),
    <Fragment key={`${keyBase}-l-${index}`}>{inline(line, `${keyBase}-${index}`)}</Fragment>,
  ]);
}

function blocks(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const lines = text.split("\n");
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushParagraph = () => {
    if (paragraph.length) out.push(<p key={`${keyBase}-p-${out.length}`}>{withBreaks(paragraph, `${keyBase}-p-${out.length}`)}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const items = list.items.map((item, index) => <li key={index}>{inline(item, `${keyBase}-li-${out.length}-${index}`)}</li>);
    out.push(list.ordered ? <ol key={`${keyBase}-ol-${out.length}`}>{items}</ol> : <ul key={`${keyBase}-ul-${out.length}`}>{items}</ul>);
    list = null;
  };
  const cells = (row: string) =>
    row
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at].replace(/\s+$/, "");
    /* a Markdown table: a | row | followed by a |---| separator */
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[at + 1] ?? "")) {
      flushParagraph();
      flushList();
      const head = cells(line);
      const rows: string[][] = [];
      at += 2;
      while (at < lines.length && /^\s*\|/.test(lines[at])) rows.push(cells(lines[at++]));
      at--;
      const key = `${keyBase}-t-${out.length}`;
      out.push(
        <div key={key} className="rt-table-wrap">
          <table>
            <thead>
              <tr>
                {head.map((cell, index) => (
                  <th key={index}>{inline(cell, `${key}-h${index}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {head.map((_, index) => (
                    <td key={index}>{inline(row[index] ?? "", `${key}-${rowIndex}-${index}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      flushList();
      const quoted: string[] = [quote[1]];
      while (at + 1 < lines.length && /^\s*>/.test(lines[at + 1])) quoted.push(lines[++at].replace(/^\s*>\s?/, ""));
      out.push(<blockquote key={`${keyBase}-q-${out.length}`}>{withBreaks(quoted, `${keyBase}-q-${out.length}`)}</blockquote>);
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    const rule = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
    if (rule) {
      flushParagraph();
      flushList();
      out.push(<hr key={`${keyBase}-hr-${out.length}`} />);
    } else if (!line.trim()) {
      flushParagraph();
      flushList();
    } else if (heading) {
      flushParagraph();
      flushList();
      out.push(<h3 key={`${keyBase}-h-${out.length}`}>{inline(heading[1], `${keyBase}-h-${out.length}`)}</h3>);
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return out;
}

/** Lets the page swap a fenced block for something richer (a live site, a
    generated image…). `closed` is false while the block is still streaming;
    `index` counts the fences in the message. Return null to keep the code. */
export type BlockRenderer = (lang: string, code: string, closed: boolean, index: number) => ReactNode | null;

/** The message text with the code of fence number `index` replaced (same counting as RichText). */
export function replaceFence(text: string, index: number, code: string): string {
  const fence = /```([\w+-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g;
  let count = 0;
  for (const match of text.matchAll(fence)) {
    if (count++ !== index) continue;
    const start = (match.index ?? 0) + match[0].indexOf("\n") + 1;
    const end = start + match[2].length;
    const body = code.endsWith("\n") ? code : `${code}\n`;
    return text.slice(0, start) + body + text.slice(end);
  }
  return text;
}

export function RichText({ text, renderBlock }: { text: string; renderBlock?: BlockRenderer }) {
  const parts: ReactNode[] = [];
  const fence = /```([\w+-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g;
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(fence)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(...blocks(text.slice(last, start), `b${index}`));
    const code = match[2].replace(/\n$/, "");
    const custom = renderBlock?.(match[1].toLowerCase(), code, match[0].endsWith("```"), index);
    parts.push(custom ? <Fragment key={`code-${index}`}>{custom}</Fragment> : <CodeBlock key={`code-${index}`} lang={match[1]} code={code} />);
    last = start + match[0].length;
    index++;
  }
  if (last < text.length) parts.push(...blocks(text.slice(last), `b${index}`));
  return <div className="rt-rich">{parts}</div>;
}
