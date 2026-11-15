import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { FAMILIES, ROOMS } from "@/marketing/inside/data";
import { INSIDE } from "@/marketing/inside/copy";
import { ShotImage } from "@/marketing/art/loader";

import "@/app-shell/shell.css";
import "@/marketing/inside/inside.css";

/* /inside — the studio, screen by screen.
 *
 * Public, because it is the page a client reads before deciding: what each screen does, what it
 * costs, and where it stops being useful. The captures are of the running build, and every card
 * carries its own honest limit next to its three claims.
 *
 * The words come from src/marketing/inside/copy.ts, chosen on the server from the zin_lang cookie:
 * the same twelve cards exist in French, English and Arabic, so the switch in the bar changes the
 * body of the page and not only the bar. The pictures, the hrefs and the family ids stay here.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].inside;
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: "/inside" },
    robots: { index: true, follow: true },
  };
}

export const dynamic = "force-dynamic";

export default async function InsidePage() {
  const lang = await getLang();
  const c = INSIDE[lang];
  const rtl = dirOf(lang) === "rtl";

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="inside" lang={lang} />

      <main className="ins-page">
        <header className="ins-head">
          <p className="ins-kicker">{c.kicker}</p>
          <h1>{c.title}</h1>
          <p className="ins-lead">{c.lead}</p>
          <p className="ins-note">{c.note}</p>
          <div className="ins-jump">
            {FAMILIES.map((family) => {
              const rooms = ROOMS.filter((room) => room.family === family.id);
              if (!rooms.length) return null;
              return (
                <a key={family.id} href={`#famille-${family.id}`} className="ins-jump-pill" title={c.families[family.id].note}>
                  {c.families[family.id].label}
                  <b>{rooms.length}</b>
                </a>
              );
            })}
          </div>
        </header>

        <section className="ins-rules">
          {c.rules.map((rule) => (
            <article key={rule.title} className="ins-rule">
              <h2>{rule.title}</h2>
              <p>{rule.text}</p>
            </article>
          ))}
        </section>

        {FAMILIES.map((family) => {
          const rooms = ROOMS.filter((room) => room.family === family.id);
          if (!rooms.length) return null;
          return (
            <section key={family.id} id={`famille-${family.id}`} className="ins-family">
              <h2 className="ins-family-head">
                {c.families[family.id].label}
                <span>{c.screens(rooms.length)}</span>
                <em>{c.families[family.id].note}</em>
              </h2>
              <div className="ins-rooms">
                {rooms.map((room, index) => {
                  const copy = c.rooms[room.id] ?? room;
                  return (
                    <article key={room.id} className={`ins-room${index % 2 ? " ins-room--flip" : ""}`} id={room.id}>
                      <figure className="ins-shot">
                        {room.shot ? (
                          <ShotImage src={room.shot} alt={copy.name} width={1200} height={750} priority={index === 0} />
                        ) : (
                          <div className="ins-shot-blank" aria-hidden>
                            <span>{c.blank}</span>
                            <em>{c.blankNote}</em>
                          </div>
                        )}
                        <figcaption>{room.href}</figcaption>
                      </figure>
                      <div className="ins-room-copy">
                        <p className="ins-room-kicker">
                          {c.families[room.family].label} · {copy.cost}
                        </p>
                        <h3>{copy.name}</h3>
                        <p className="ins-room-lead">{copy.lead}</p>
                        <ul>
                          {copy.points.map((point) => (
                            <li key={point}>{point}</li>
                          ))}
                        </ul>
                        <p className="ins-room-limit">
                          <b>{c.limitLabel}</b> {copy.limit}
                        </p>
                        <Link href={room.href} className="ins-cta">
                          {copy.cta} <span aria-hidden>&larr;</span>
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

        <section className="ins-end">
          <h2>{c.end.title}</h2>
          <ul>
            {c.end.items.map((item) => (
              <li key={item.slice(0, 24)}>{item}</li>
            ))}
          </ul>
          <div className="ins-end-cta">
            <Link href="/services#demande" className="ins-cta ins-cta--big">
              {c.end.cta}
            </Link>
            <Link href="/directory" className="ins-cta ins-cta--ghost">
              {c.end.all}
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter lang={lang} />
    </div>
  );
}
