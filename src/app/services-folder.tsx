"use client";

import { useState } from "react";

/* Section 03 — le dossier qui s'ouvre et se ferme (façon affiche « Social
   Media Flyer Designs ») : les 6 services sont des flyers rangés dans un
   grand dossier vert. Clic = le dossier s'ouvre, les flyers sortent en
   éventail ; clic sur un flyer (ou une vignette en dessous) = son détail
   s'affiche sur le dossier. Clic à nouveau = tout se referme. */

export type ServiceItem = { icon: string; name: string; desc: string; price: string; market: string };

const TAGS = [
  { text: "دارجة مغربية", className: "lx-tag--lime", style: { top: "4%", insetInlineStart: "6%", transform: "rotate(-9deg)" } },
  { text: "أثمنة بالدرهم", className: "lx-tag--amber", style: { top: "0%", insetInlineStart: "38%", transform: "rotate(4deg)" } },
  { text: "SENTINEL", className: "lx-tag--pink", style: { top: "9%", insetInlineEnd: "7%", transform: "rotate(10deg)" } },
  { text: "مواقع وتطبيقات", className: "lx-tag--cyan", style: { top: "26%", insetInlineStart: "1%", transform: "rotate(-13deg)" } },
  { text: "أسعار السوق", className: "lx-tag--violet", style: { top: "30%", insetInlineEnd: "2%", transform: "rotate(12deg)" } },
] as const;

export function ServicesFolder({ services }: { services: ServiceItem[] }) {
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const current = selected !== null ? services[selected] : undefined;

  const pick = (index: number) => {
    setSelected(index);
    setOpen(true);
  };

  return (
    <div className="lx-folderwrap">
      {TAGS.map((tag) => (
        <span key={tag.text} className={`lx-tag ${tag.className}`} style={tag.style} aria-hidden>
          {tag.text}
        </span>
      ))}

      <button
        type="button"
        className="lx-folder"
        data-open={open}
        aria-expanded={open}
        aria-label={open ? "إغلاق مجلد الخدمات" : "فتح مجلد الخدمات"}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="lx-flyers" aria-hidden={!open}>
          {services.map((service, index) => {
            const spread = index - (services.length - 1) / 2;
            return (
              <span
                key={service.name}
                className="lx-flyer"
                style={{ "--tx": `${spread * 62}%`, "--rot": `${spread * 7}deg`, zIndex: 10 - Math.abs(spread) } as React.CSSProperties}
                onClick={(event) => {
                  event.stopPropagation();
                  pick(index);
                }}
              >
                <span className="lx-flyer-icon" aria-hidden>{service.icon}</span>
                <b>{service.name}</b>
                <i>{service.price}</i>
              </span>
            );
          })}
        </span>

        <span className="lx-folder-back" aria-hidden />
        <span className="lx-folder-front">
          {current ? (
            <span className="lx-folder-detail">
              <span className="lx-folder-detail-icon" aria-hidden>{current.icon}</span>
              <b>{current.name}</b>
              <span>{current.desc}</span>
              <strong>{current.price}</strong>
              <small>📊 السوق: {current.market}</small>
            </span>
          ) : (
            <span className="lx-folder-detail">
              <b className="lx-folder-name">📂 الخدمات الكاملة</b>
              <span>{open ? "انقر على أي خدمة طائرة باش تشوف تفاصيلها وثمنها" : "انقر باش تفتح المجلد وتشوف الخدمات"}</span>
              <small>{services.length} خدمات · أثمنة بالدرهم بمراجع السوق العالمي</small>
            </span>
          )}
          <span className="lx-folder-state" aria-hidden>{open ? "▾ مفتوح — انقر للإغلاق" : "▸ مغلق — انقر للفتح"}</span>
        </span>
      </button>

      <div className="lx-thumbs" role="list" aria-label="كل الخدمات">
        {services.map((service, index) => (
          <button
            key={service.name}
            type="button"
            role="listitem"
            className="lx-thumb"
            data-active={selected === index}
            onClick={() => pick(index)}
          >
            <span aria-hidden>{service.icon}</span>
            <b>{service.name}</b>
            <i>{service.price}</i>
          </button>
        ))}
      </div>
    </div>
  );
}
