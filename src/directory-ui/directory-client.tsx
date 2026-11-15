"use client";

/* /directory — every page on this site, on one page.
 *
 * This is the answer to the complaint that started this pass: "l-client khaso ydkhol sit y l9a kolchi fi blasa
 * wahda". A menu can only hold so much before it is a wall; the honest fix is a page that lists the whole
 * site, grouped by what a person is trying to do, with a search box that also understands Darija.
 *
 * Everything here is read from src/nav/sitemap.ts, so it cannot drift from the bar or the ⌘K palette.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { Icons } from "@/app-shell/icons";

import { SECTIONS, searchPlaces, visiblePlaces } from "@/nav/sitemap";

import { useSession } from "@/app-shell/session-store";

import "./directory.css";

export function DirectoryClient() {
  const [query, setQuery] = useState("");
  /* T118: an owner-only page is not on the map a client reads — same rule as the drawer and ⌘K, and
     read from the same place (src/nav/sitemap.ts → visiblePlaces) so the three cannot drift */
  const { me } = useSession();
  const admin = me?.role === "admin";
  const places = useMemo(() => visiblePlaces(admin), [admin]);
  const hits = useMemo(() => (query.trim() ? searchPlaces(query, 40, admin) : null), [query, admin]);

  return (
    <div className="dr">
      <header className="dr-head">
        <p className="dr-kicker">Everything, in one place</p>
        <h1>
          {places.length} pages, {SECTIONS.length} groups, one map
        </h1>
        <p className="dr-lede">
          Zin is one studio with one menu. Below is every page it has, grouped by what you are trying to do — not by when it
          was built. Type a word to narrow it: English, French or Darija all work.
        </p>
        <div className="dr-search">
          <Icons.search />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try “voix”, “clients”, “video”, “prix”, “learn”…"
            aria-label="Search every page"
            spellCheck={false}
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear">
              <Icons.close />
            </button>
          ) : (
            <kbd>⌘K</kbd>
          )}
        </div>
        <nav className="dr-chips" aria-label="Groups">
          {SECTIONS.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="dr-chip">
              {section.label}
              <span>{section.note}</span>
            </a>
          ))}
        </nav>
      </header>

      {hits ? (
        <section className="dr-section" aria-live="polite">
          <div className="dr-section-head">
            <h2>{hits.length ? `${hits.length} match${hits.length === 1 ? "" : "es"}` : "Nothing matched"}</h2>
            <p>
              {hits.length
                ? "Best matches first."
                : "Try a shorter word — “voice”, “photo”, “client”, “code”, “learn” — or open the ⌘K box from any page."}
            </p>
          </div>
          <div className="dr-grid">
            {hits.map((place) => (
              <Card key={place.href} place={place} />
            ))}
          </div>
        </section>
      ) : (
        SECTIONS.map((section) => {
          const group = places.filter((place) => place.section === section.id);
          const Icon = Icons[section.icon] ?? Icons.arrow;
          return (
            <section key={section.id} id={section.id} className="dr-section">
              <div className="dr-section-head">
                <h2>
                  <span className="dr-section-icon">
                    <Icon />
                  </span>
                  {section.label}
                  <em>{group.length}</em>
                </h2>
                <p>{section.note}</p>
              </div>
              <div className="dr-grid">
                {group.map((place) => (
                  <Card key={place.href} place={place} />
                ))}
              </div>
            </section>
          );
        })
      )}

      <footer className="dr-foot">
        <div>
          <strong>Cannot find it?</strong>
          <p>
            Press <kbd>⌘K</kbd> (or <kbd>Ctrl</kbd> <kbd>K</kbd>, or <kbd>/</kbd>) on any page and search the same list from wherever you are —
            that box and this page read the same file.
          </p>
        </div>
        <Link href="/support" className="zn-btn zn-btn-ghost">
          <Icons.mail /> Ask a human
        </Link>
      </footer>
    </div>
  );
}

function Card({ place }: { place: ReturnType<typeof visiblePlaces>[number] }) {
  const Icon = Icons[place.icon] ?? Icons.arrow;
  return (
    <Link href={place.href} className="dr-card" data-admin={place.admin ? "1" : undefined}>
      <span className="dr-card-icon">
        <Icon />
      </span>
      <span className="dr-card-body">
        <strong>
          {place.label}
          {place.admin ? <em className="dr-tag">admin</em> : null}
        </strong>
        <small>{place.desc}</small>
      </span>
      <span className="dr-card-go">
        <Icons.arrow />
      </span>
    </Link>
  );
}
