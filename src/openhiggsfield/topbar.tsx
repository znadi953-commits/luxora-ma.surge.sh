"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { VIEWS, VIEW_LABELS, type GalleryView } from "./data";
import { GpuQuotaPill } from "./gpu-quota";
import { AssetsIcon, HeartIcon, ImageIcon, VideoIcon } from "./icons";

const VIEW_ICONS: Record<GalleryView, () => React.ReactNode> = {
  image: () => <ImageIcon />,
  video: () => <VideoIcon />,
  assets: () => <AssetsIcon />,
  favorites: () => <HeartIcon size={15} />,
};

export function Topbar({
  view,
  onView,
  busy,
}: {
  view: GalleryView;
  onView: (next: GalleryView) => void;
  busy: boolean;
}) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);

  /* The indicator is measured rather than derived from equal columns, so it
     morphs to each label's real width instead of padding the short ones. */
  useEffect(() => {
    const tabs = tabsRef.current;
    if (!tabs) return;
    let live = true;
    const measure = () => {
      const active = tabs.querySelector<HTMLElement>('[aria-selected="true"]');
      if (live && active) setThumb({ x: active.offsetLeft, w: active.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tabs);
    // Inter swaps in after first paint and the labels resize under it.
    void document.fonts.ready.then(measure);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [view]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const from = VIEWS.indexOf(view);
      const to =
        event.key === "ArrowRight"
          ? (from + 1) % VIEWS.length
          : event.key === "ArrowLeft"
            ? (from - 1 + VIEWS.length) % VIEWS.length
            : event.key === "Home"
              ? 0
              : event.key === "End"
                ? VIEWS.length - 1
                : -1;
      if (to < 0) return;
      event.preventDefault();
      onView(VIEWS[to]!);
      tabsRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
    },
    [onView, view],
  );

  return (
    <div className="ohf-topbar">
      <h1 className="ohf-sr">OpenHiggsfield AI — Open source AI studio</h1>

      <div className="ohf-bar ohf-enter-1">
        <div
          className="ohf-tabs"
          role="tablist"
          aria-label="Gallery scope"
          ref={tabsRef}
          onKeyDown={onKeyDown}
        >
          <span
            className="ohf-thumb"
            data-ready={thumb !== null}
            aria-hidden
            style={
              {
                "--thumb-x": `${thumb?.x ?? 0}px`,
                "--thumb-w": `${thumb?.w ?? 0}px`,
              } as React.CSSProperties
            }
          />
          {VIEWS.map((id) => {
            const selected = view === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`ohf-tab-${id}`}
                aria-selected={selected}
                aria-controls="ohf-panel"
                tabIndex={selected ? 0 : -1}
                className="ohf-tab"
                data-view={id}
                /* Favorites is the one scope that goes icon-only on a narrow
                   pill, so its name is stated rather than left to the mark. */
                aria-label={VIEW_LABELS[id]}
                title={id === "favorites" ? VIEW_LABELS[id] : undefined}
                onClick={() => onView(id)}
              >
                {VIEW_ICONS[id]()}
                <span className="ohf-tab-label">{VIEW_LABELS[id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Every model left in the studio is free; the HD image and video ones share the
          free daily GPU, so this pill says what is left of it — and its lamp is the
          studio's liveness, the one place accent moves. */}
      <div className="ohf-bar ohf-enter-1 ohf-gpu-bar">
        <GpuQuotaPill busy={busy} />
      </div>

      {/* The site's other tools — AI chat, voice (Whisper, voices, cloning) and
          the video montage — in one pill, each with its word. */}
      <div className="ohf-bar ohf-enter-1 ohf-tools">
        <Link href="/chat" className="ohf-key ohf-navlink" aria-label="AI chat and router" title="AI chat (free models) and router">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          </svg>
          <span className="ohf-key-text">Chat</span>
        </Link>
        <Link href="/voice" className="ohf-key ohf-navlink" aria-label="Voice tools" title="Voice: speech to text (Whisper), text to speech, voice cloning">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
          <span className="ohf-key-text">Voice</span>
        </Link>
        <Link href="/montage" className="ohf-key ohf-navlink" aria-label="Video montage" title="Montage: join clips, add voice, text and subtitles, export MP4">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <path d="M3 9h18M3 15h18M8 5v4M16 5v4M8 15v4M16 15v4" />
          </svg>
          <span className="ohf-key-text">Montage</span>
        </Link>
        <Link href="/insta" className="ohf-key ohf-navlink" aria-label="Insta Studio" title="Insta: reel scripts, captions, carousels and stories, scored before you post">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
          </svg>
          <span className="ohf-key-text">Insta</span>
        </Link>
        <Link href="/motion" className="ohf-key ohf-navlink" aria-label="Motion" title="Motion: animated text videos (titles, promos, kinetic words) saved as MP4">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 17c3-9 6-9 8-4s5 5 8-4" />
            <path d="M4 7h4M16 17h4" />
          </svg>
          <span className="ohf-key-text">Motion</span>
        </Link>
        <Link href="/leads" className="ohf-key ohf-navlink" aria-label="Leads" title="Leads: businesses in a city with phone, e-mail, website — export or build them a site">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
          <span className="ohf-key-text">Leads</span>
        </Link>
        <Link href="/flow" className="ohf-key ohf-navlink" aria-label="Workflows" title="Workflows: chain AI, web, documents, code and images — Dify-style">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="3" width="7" height="6" rx="1.6" />
            <rect x="14" y="15" width="7" height="6" rx="1.6" />
            <path d="M6.5 9v3.5a2 2 0 0 0 2 2H14M17.5 15v-3" />
            <circle cx="17.5" cy="9.5" r="2.5" />
          </svg>
          <span className="ohf-key-text">Flows</span>
        </Link>
      </div>
    </div>
  );
}
