"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import "./plans-slider.css";

/* The price section as a slider, the way the reference does it: one card in the light, its neighbours
 * smaller and dimmed at the edges, a chevron on each side, and a counter underneath.
 *
 * Why a slider here at all: four prices side by side on a phone means four columns of six pixels, and
 * on a desktop it means the visitor reading a table instead of choosing. One card at a time, with the
 * price as the headline, is the same information with a decision attached.
 *
 * What it is not: a carousel that traps the page. The markup is a real list — every card is in the
 * HTML with its price and its door, so a crawler and a browser with no JavaScript both get all four —
 * and the controls are real buttons. Keyboard arrows, the two buttons, the dots, and a horizontal
 * swipe all do the same thing, and `prefers-reduced-motion` turns the travel off without hiding any
 * card.
 */

export type Slide = {
  id: string;
  /** the big word on the card */
  name: string;
  /** the price, already formatted */
  price: string;
  /** "par mois", "en une fois"… */
  note: string;
  /** the tokens line */
  tokens: string;
  /** the three things the plan gives */
  perks: string[];
  /** what the button says */
  cta: string;
  href: string;
  /** the small word above the title: "subscription" / "one-off", in the page's language */
  kicker: string;
  /** the one we open on */
  popular?: boolean;
  /** the one-off pack, which is not a subscription */
  once?: boolean;
};

export function PlansSlider({
  slides,
  labels,
}: {
  slides: Slide[];
  labels: { region: string; prev: string; next: string; goto: string; of: string };
}) {
  const start = Math.max(0, slides.findIndex((slide) => slide.popular));
  const [current, setCurrent] = useState(start === -1 ? 0 : start);
  const strip = useRef<HTMLUListElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  /** set by the first real interaction; before that, nothing on this page may scroll itself */
  const touched = useRef(false);

  const go = useCallback(
    (next: number) => setCurrent(Math.max(0, Math.min(slides.length - 1, next))),
    [slides.length],
  );


  /** every control goes through here, so a real interaction is what unlocks the scroll above */
  const moveTo = useCallback(
    (next: number) => {
      touched.current = true;
      go(next);
    },
    [go],
  );

  /* the arrows of the keyboard, only while the slider has the focus: a page-level listener that
     swallowed left and right would break the reader's own scrolling */
  const onKey = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveTo(current + 1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveTo(current - 1);
      }
      if (event.key === "Home") moveTo(0);
      if (event.key === "End") moveTo(slides.length - 1);
    },
    [current, go, slides.length],
  );

  /* a swipe on a phone: a few pixels of vertical tolerance so a scroll is never read as a swipe */
  const onTouchStart = (event: React.TouchEvent) => {
    const point = event.touches[0];
    if (point) touch.current = { x: point.clientX, y: point.clientY };
  };

  const onTouchEnd = (event: React.TouchEvent) => {
    const start_ = touch.current;
    const point = event.changedTouches[0];
    touch.current = null;
    if (!start_ || !point) return;
    const dx = point.clientX - start_.x;
    const dy = point.clientY - start_.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    go(current + (dx < 0 ? 1 : -1));
  };

  /* Keep the opened card in view — but only once someone has driven it.
   *
   * The first version ran this on mount, and `scrollIntoView` on a card that sits 7 000 px down the
   * page dragged the whole document there: the visitor opened the site inside the price section and
   * never saw the headline. The same defect the embedded terminal had. So: no scroll on the first
   * render, and afterwards only if the card is actually outside the viewport. */
  useEffect(() => {
    if (!touched.current) return;
    const card = strip.current?.children[current] as HTMLElement | undefined;
    if (!card) return;
    const box = card.getBoundingClientRect();
    const outside = box.left < 0 || box.right > window.innerWidth;
    if (!outside) return;
    card.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [current]);


  return (
    <div
      className="plans-slider"
      data-current={current}
      role="group"
      aria-roledescription="carrousel"
      aria-label={labels.region}
      onKeyDown={onKey}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <ul className="plans-track" ref={strip}>
        {slides.map((slide, index) => {
          const offset = index - current;
          const distance = Math.abs(offset);
          /* the geometry is computed here and not in CSS: `abs()` inside `min()` is still young in
             some browsers, and a card that lands in the wrong place is worse than a card that moves */
          const step = Math.min(distance, 2.4);
          const scale = 1 - Math.min(distance, 2) * 0.14;
          const look = {
            transform: `translateX(calc(${offset} * (var(--card-w) * 0.72))) scale(${scale.toFixed(3)}) rotateY(${(offset * -12).toFixed(1)}deg)`,
            opacity: 1 - Math.min(distance, 2) * 0.34,
            filter: `saturate(${(1 - Math.min(distance, 2) * 0.45).toFixed(2)}) brightness(${(1 - Math.min(distance, 2) * 0.14).toFixed(2)})`,
            zIndex: 10 - Math.min(distance, 3),
          } as React.CSSProperties;
          void step;
          return (
            <li
              key={slide.id}
              className="plans-card"
              data-active={offset === 0}
              data-offset={Math.max(-2, Math.min(2, offset))}
              data-far={distance > 2}
              aria-hidden={distance > 1}
              style={look}
            >
              <div className="plans-card-face">
                {/* the light behind the card the way the reference lights its centre */}
                <span className="plans-halo" aria-hidden />
                <span className="plans-kicker">{slide.kicker}</span>
                <h3>{slide.name}</h3>
                <b className="plans-price">
                  {slide.price}
                  <small>{slide.note}</small>
                </b>
                <span className="plans-tokens">{slide.tokens}</span>
                <ul className="plans-perks">
                  {slide.perks.map((perk) => (
                    <li key={perk}>{perk}</li>
                  ))}
                </ul>
                <Link href={slide.href} className="plans-cta" tabIndex={offset === 0 ? 0 : -1}>
                  {slide.cta}
                </Link>
              </div>
              {/* a card you can click to bring it into the light — it does what the arrows do */}
              <button
                type="button"
                className="plans-pick"
                aria-label={`${labels.goto} ${slide.name}`}
                tabIndex={offset === 0 ? -1 : 0}
                onClick={() => moveTo(index)}
              />
            </li>
          );
        })}
      </ul>

      <button type="button" className="plans-arrow plans-arrow--prev" onClick={() => moveTo(current - 1)} disabled={current === 0} aria-label={labels.prev}>
        <span aria-hidden>&#8249;</span>
      </button>
      <button type="button" className="plans-arrow plans-arrow--next" onClick={() => moveTo(current + 1)} disabled={current === slides.length - 1} aria-label={labels.next}>
        <span aria-hidden>&#8250;</span>
      </button>

      <div className="plans-dots" role="tablist" aria-label={labels.region}>
        {slides.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            role="tab"
            aria-selected={index === current}
            aria-label={`${labels.goto} ${slide.name}`}
            className="plans-dot"
            onClick={() => moveTo(index)}
          >
            <span aria-hidden />
          </button>
        ))}
        <span className="plans-count" aria-live="polite">
          {String(current + 1).padStart(2, "0")} {labels.of} {String(slides.length).padStart(2, "0")}
        </span>
      </div>
    </div>
  );
}
