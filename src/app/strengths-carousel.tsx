"use client";

import { useCallback, useEffect, useState } from "react";

/* Section 02 — carrousel immersif façon visionneuse spatiale (affiche
   « Russie ») : une carte centrale nette, les voisines en retrait des deux
   côtés, flèches ‹ ›, compteur 1/6, puces d'infos sous la carte et points
   de navigation. Clavier et clic sur une carte latérale acceptés. */

export type StrengthItem = { icon: string; title: string; text: string };

export function StrengthsCarousel({ items, images }: { items: StrengthItem[]; images: string[] }) {
  const [index, setIndex] = useState(0);
  const total = items.length;
  const go = useCallback((next: number) => setIndex(((next % total) + total) % total), [total]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") go(index - 1);
      if (event.key === "ArrowRight") go(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const current = items[index]!;

  return (
    <div className="lx-cover">
      <div className="lx-cover-head">
        <b>{current.title}</b>
        <span>{index + 1} / {total}</span>
      </div>

      <div className="lx-cover-stage">
        <button type="button" className="lx-cover-arrow" onClick={() => go(index - 1)} aria-label="السابق">‹</button>
        {items.map((item, i) => {
          let offset = i - index;
          if (offset > total / 2) offset -= total;
          if (offset < -total / 2) offset += total;
          const abs = Math.abs(offset);
          return (
            <button
              key={item.title}
              type="button"
              className="lx-cover-card"
              data-center={abs === 0}
              aria-label={item.title}
              aria-hidden={abs > 2}
              tabIndex={abs === 0 ? 0 : -1}
              style={{
                transform: `translateX(${offset * 62}%) scale(${abs === 0 ? 1 : abs === 1 ? 0.78 : 0.6}) rotateY(${offset * -9}deg)`,
                zIndex: 10 - abs,
                opacity: abs > 2 ? 0 : 1,
                pointerEvents: abs > 2 ? "none" : "auto",
              }}
              onClick={() => go(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={images[i % images.length]} alt="" loading="lazy" />
              <span className="lx-cover-shade" aria-hidden />
              <span className="lx-cover-meta">
                <span className="lx-cover-icon" aria-hidden>{item.icon}</span>
                <b>{item.title}</b>
                {abs === 0 ? <span className="lx-cover-text">{item.text}</span> : null}
              </span>
              {abs === 0 ? <span className="lx-cover-count">{index + 1} / {total}</span> : null}
            </button>
          );
        })}
        <button type="button" className="lx-cover-arrow" onClick={() => go(index + 1)} aria-label="التالي">›</button>
      </div>

      <div className="lx-cover-chips" aria-label="أرقام قابلة للتحقق">
        <span>🤖 576 وكيل</span>
        <span>🏆 500/500 امتحان</span>
        <span>🧰 37 أمرًا</span>
        <span>📚 193 وثيقة</span>
      </div>

      <div className="lx-cover-dots" role="tablist" aria-label="نقاط القوة">
        {items.map((item, i) => (
          <button
            key={item.title}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={item.title}
            data-active={i === index}
            onClick={() => go(i)}
          />
        ))}
      </div>
    </div>
  );
}
