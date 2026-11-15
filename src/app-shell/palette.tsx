"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Icons } from "./icons";

import { visiblePlaces, searchPlaces } from "@/nav/sitemap";

import { useSession } from "./session-store";

/* ⌘K / Ctrl+K — one box over everything.
 *
 * Sixty pages need two ways in, not one: a menu for whoever knows roughly where they are going, and
 * a search for whoever knows what they want to DO. This is the second. It floats over every page,
 * opens on ⌘K, Ctrl+K or "/", and searches the single list in src/nav/sitemap.ts — labels,
 * descriptions and the Darija words ("sawt", "mappe", "flous").
 */

const QUICK = [
  { href: "/chat", label: "New chat", hint: "ask anything" },
  { href: "/agent", label: "Run the agent", hint: "a task, done" },
  { href: "/voice", label: "Hear the voices", hint: "322 of them" },
  { href: "/leads", label: "Find clients", hint: "phones and e-mails" },
  { href: "/directory", label: "Everything, in one page", hint: "the map" },
];

export function CommandPalette({ trigger = "bar" }: { trigger?: "bar" | "icon" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? "") || Boolean(target?.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.key === "Escape") setOpen(false);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const timer = window.setTimeout(() => input.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  /* T118: an owner-only page is not in the palette of anybody who is not the owner */
  const { me } = useSession();
  const admin = me?.role === "admin";

  const results = useMemo(() => {
    if (!query.trim()) {
      return QUICK.map((row) => ({ href: row.href, label: row.label, desc: row.hint, icon: "arrow" as const }));
    }
    return searchPlaces(query, 10, admin).map((place) => ({ href: place.href, label: place.label, desc: place.desc, icon: place.icon }));
  }, [query, admin]);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % Math.max(1, results.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % Math.max(1, results.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const pick = results[active];
      if (pick) go(pick.href);
    }
  };

  return (
    <>
      {trigger === "icon" ? (
        <button type="button" className="zn-icon-btn zn-palette-icon" aria-label="Search everything (Ctrl+K)" onClick={() => setOpen(true)}>
          <Icons.search />
        </button>
      ) : (
        <button type="button" className="zn-palette-btn" onClick={() => setOpen(true)} aria-label="Search everything (Ctrl+K)">
          <Icons.search />
          <span>Everything</span>
          <kbd>⌘K</kbd>
        </button>
      )}

      {open && mounted
        ? createPortal(
            <div className="zn-palette-scrim" role="dialog" aria-modal="true" aria-label="Search everything" onClick={() => setOpen(false)}>
              <div className="zn-palette" onClick={(event) => event.stopPropagation()}>
                <div className="zn-palette-input">
                  <Icons.search />
                  <input
                    ref={input}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setActive(0);
                    }}
                    onKeyDown={onKeyDown}
                    placeholder="Search a page, a tool, or what you want to do…"
                    aria-label="Search everything"
                    spellCheck={false}
                  />
                  <kbd>esc</kbd>
                </div>
                <ul className="zn-palette-list" role="listbox">
                  {results.map((row, index) => {
                    const Icon = Icons[row.icon as keyof typeof Icons] ?? Icons.arrow;
                    return (
                      <li key={`${row.href}-${row.label}`} role="option" aria-selected={index === active}>
                        <Link
                          href={row.href}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => setOpen(false)}
                          data-active={index === active ? "1" : "0"}
                        >
                          <Icon />
                          <span className="zn-palette-label">{row.label}</span>
                          <span className="zn-palette-desc">{row.desc}</span>
                        </Link>
                      </li>
                    );
                  })}
                  {!results.length ? (
                    <li className="zn-palette-none">
                      Nothing matches “{query}”. The <Link href="/directory">whole map</Link> is a single page, if you would rather look.
                    </li>
                  ) : null}
                </ul>
                <footer className="zn-palette-foot">
                  <span>
                    <kbd>↑</kbd>
                    <kbd>↓</kbd> to move · <kbd>↵</kbd> to open
                  </span>
                  <Link href="/directory" onClick={() => setOpen(false)}>
                    See all {visiblePlaces(admin).length} pages →
                  </Link>
                </footer>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
