"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { SECTIONS, visiblePlaces } from "@/nav/sitemap";

/* L'icône « Tout le site » dans le chat : un bouton sur le côté, un panneau avec
   TOUTES les pages du studio (src/nav/sitemap.ts, la même liste que /directory),
   cherchable — pour que le client ne se perde jamais. Comptes calculés depuis la liste. */

export function SiteMenu({ variant = "fab" }: { variant?: "fab" | "nav" } = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const places = useMemo(() => visiblePlaces(false), []);
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? places.filter(
        (p) =>
          p.label.toLowerCase().includes(needle) ||
          p.desc.toLowerCase().includes(needle) ||
          p.href.toLowerCase().includes(needle) ||
          (p.tags ?? []).some((t) => t.toLowerCase().includes(needle)),
      )
    : places;

  return (
    <>
      {variant === "nav" ? (
        <button
          type="button"
          className="rt-nav-item"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label="Tout le site — chaque page du studio"
          title="Tout le site — chaque page du studio"
        >
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="3" width="7.5" height="7.5" rx="1.8" />
            <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" />
            <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" />
            <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" />
          </svg>
          Tout le site
        </button>
      ) : (
        <button
          type="button"
          className="zsm-btn"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label="القائمة — كل صفحات الموقع"
          title="Tout le site"
        >
          <span className="zsm-burger" aria-hidden>☰</span>
        </button>
      )}

      {open && (
        <div className="zsm-overlay" role="dialog" aria-modal="true" aria-label="القائمة — كل صفحات الموقع" onClick={() => setOpen(false)}>
          <aside className="zsm-panel" onClick={(e) => e.stopPropagation()}>
            <div className="zsm-head">
              <h2>🗂️ القائمة — كل الموقع <span>{filtered.length}/{places.length} صفحة</span></h2>
              <button type="button" className="zsm-x" onClick={() => setOpen(false)} aria-label="Fermer">✕</button>
            </div>
            <input
              className="zsm-search"
              type="search"
              placeholder="قلب على صفحة… (ثمن، فيديو، دارجة، أمن، وكلاء…)"
              aria-label="Chercher une page"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {SECTIONS.map((section) => {
              const inSection = filtered.filter((p) => p.section === section.id);
              if (!inSection.length) return null;
              return (
                <section key={section.id} className="zsm-group">
                  <h3>{section.label} <em>{inSection.length}</em></h3>
                  <div className="zsm-list">
                    {inSection.map((place) => (
                      <Link key={place.href} href={place.href} className="zsm-item" onClick={() => setOpen(false)}>
                        <b>{place.label}</b>
                        <span>{place.desc}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
            {!filtered.length && <p className="zsm-empty">Aucune page ne correspond — essayez un autre mot.</p>}
          </aside>
        </div>
      )}
    </>
  );
}
