import Link from "next/link";

import { formatPrice, formatTokens, type Pricing } from "@/billing/catalog";
import { Hub } from "@/app-shell/hub";
import { LangSwitch } from "@/i18n/lang-switch";
import type { Lang } from "@/i18n/lang";
import { dirOf } from "@/i18n/server";
import { SiteFooter } from "@/app-shell/site-footer";
import { mascotSvg } from "@/mascot/svg";
import { SERVICES, FROM_PRICE } from "@/services/catalog";
import { TerminalClient } from "@/terminal-ui/terminal-client";

import { AgentsArt, RoomsArt } from "./art/scenes";
import { StartOrder, StartTour, StartTry } from "./art/starts";
import { INSIDE } from "./inside/copy";
import { PlansSlider, type Slide } from "./plans-slider";
import { LANDING } from "./landing-copy";

import "./art/art.css";
import "./landing.css";

/* The public home page — a sales page, not a feature list.
 *
 * The old home explained what the machine can do and asked for a signup. A client who wants a site
 * does not care what the machine can do; he cares what arrives, when, and how much. So this page
 * answers those three questions in that order, and the studio's free tools are the proof rather than
 * the pitch: the terminal really runs under the fold, the audit really scores his own site.
 *
 * Two rules kept from the rest of the studio: the price is on the page (never "contact us"), and
 * nothing is claimed that the site cannot demonstrate one click away.
 */

type LeadId = "audit" | "content" | "site";

/* The wall under the headline.
 *
 * Twelve captures of this build, arranged as a drum: each panel is a face of a cylinder, the cylinder
 * turns, and the reader sees the studio go past without the page moving. No video file, no script —
 * a CSS transform, so it survives a slow connection, a reduced-motion setting and JavaScript off.
 *
 * The names are not repeated here: they are the tour's own room names (src/marketing/inside/copy.ts),
 * in the reader's language, so a screen cannot be called one thing on the home page and another on
 * /inside. */
const WALL: { id: string; src: string }[] = [
  { id: "services", src: "/landing/tour/services.webp" },
  { id: "montage", src: "/landing/tour/montage.webp" },
  { id: "chat", src: "/landing/tour/chat.webp" },
  { id: "terminal", src: "/landing/tour/terminal.webp" },
  { id: "voice", src: "/landing/tour/voice.webp" },
  { id: "studio", src: "/landing/tour/studio.webp" },
  { id: "verify", src: "/landing/tour/verify.webp" },
  { id: "math", src: "/landing/tour/math.webp" },
  { id: "security", src: "/landing/tour/security.webp" },
  { id: "agents", src: "/landing/tour/agents.webp" },
  { id: "billing", src: "/landing/tour/billing.webp" },
];
const LEAD: LeadId[] = ["audit", "content", "site"];

/** the five words of the bar, in the page's own language */
const NAV: Record<Lang, { prices: string; engine: string; tour: string; services: string; signin: string }> = {
  fr: { prices: "Les prix", engine: "Le moteur", tour: "La visite", services: "Services", signin: "Se connecter" },
  en: { prices: "Prices", engine: "The engine", tour: "The tour", services: "Services", signin: "Sign in" },
  ar: { prices: "الأسعار", engine: "المحرّك", tour: "الجولة", services: "الخدمات", signin: "تسجيل الدخول" },
};

function landingNav(lang: Lang, key: keyof (typeof NAV)["fr"]): string {
  return NAV[lang][key];
}

/** the price line in the page's own language — the number is the catalog's, the words are not */
function priceIn(lang: Lang, amount: number): string {
  const formatted = new Intl.NumberFormat("fr-MA").format(amount);
  return `${LANDING[lang].priceNote.from} ${formatted} MAD`;
}

export function SalesLanding({ pricing, lang }: { pricing: Pricing; lang: Lang }) {
  const pack = pricing.packs[0];
  const c = LANDING[lang];
  const rtl = dirOf(lang) === "rtl";
  const leads = LEAD.map((id) => ({ id, service: SERVICES.find((item) => item.id === id)! })).filter((entry) => Boolean(entry.service));

  /* the four prices, in the order a visitor meets them: the one-off pack, then the three plans. The
     popular plan is the one the slider opens on, which is why it is marked here and not in the CSS. */
  const planSlides: Slide[] = [
    ...(pack
      ? [
          {
            id: pack.id,
            name: c.plans.packName,
            price: formatPrice(pack.price),
            note: c.plans.tokensOnce,
            tokens: `${formatTokens(pack.tokens)} ${c.plans.tokensWord}`,
            perks: c.plans.packPerks,
            cta: c.plans.start,
            href: "/signup",
            kicker: c.plans.packKicker,
            once: true,
          } satisfies Slide,
        ]
      : []),
    ...pricing.plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      price: formatPrice(plan.price),
      note: c.plans.perMonth,
      tokens: `${formatTokens(plan.tokens)} ${c.plans.tokensWord}`,
      /* the card's three lines come from the page's own table; the catalog's perks are a fallback
         for a plan the table does not know yet, never the rule */
      perks: c.plans.planPerks[plan.id] ?? plan.perks.slice(0, 3),
      cta: plan.popular ? c.plans.popular : c.plans.choose,
      href: "/signup",
      kicker: c.plans.planKicker,
      popular: plan.popular === true,
    })),
  ];

  return (
    <div lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <header className="zn-land-nav land-nav">
        <Link href="/" className="land-brand" aria-label="Zin — accueil / home">
          <span className="land-brand-z" aria-hidden>
            z
          </span>
          <span>
            zin<i>.</i>
          </span>
        </Link>
        <nav aria-label="Sections" className="land-nav-links">
          <a href="#livraison">{c.delivery.kicker}</a>
          <a href="#prix">{landingNav(lang, "prices")}</a>
          <a href="#essayer">{c.try.kicker}</a>
          <Link href="/content">{landingNav(lang, "engine")}</Link>
          <Link href="/inside">{landingNav(lang, "tour")}</Link>
          <Link href="/services">{landingNav(lang, "services")}</Link>
        </nav>
        <span className="land-nav-space" />
        {/* the switch sits before the sign-in link: a client who reads English should be able to say
            so before creating an account, not after */}
        <LangSwitch compact lang={lang} />
        <Link href="/login" className="land-signin">
          {landingNav(lang, "signin")}
        </Link>
        <Link href="/services#demande" className="land-cta-sm">
          {c.hero.quote}
        </Link>
      </header>

      <main className="land">
        {/* ── the pitch ─────────────────────────────────────────────────
            Centred, the way a client reads a poster before he reads a document: one sentence, one
            button, then the studio itself turning under it. The prices are one scroll below —
            in the sheet, in the offers, and in the three columns' own words. */}
        <section className="land-stage">
          <div className="land-stage-copy">
            <p className="land-eyebrow">
              <span className="land-pulse" aria-hidden />
              {c.hero.eyebrow}
            </p>
            <h1>
              {c.hero.titleA} <em>{c.hero.titleEm}</em>
              <span>{c.hero.titleB}</span>
            </h1>
            <p className="land-lead">{c.hero.lead}</p>

            <div className="land-stage-actions">
              <Link href="/services#demande" className="land-pill">
                {c.hero.quote}
                <span aria-hidden>&rarr;</span>
              </Link>
              <Link href="/inside" className="land-stage-ghost">
                {c.hero.tour} <span aria-hidden>&rarr;</span>
              </Link>
            </div>

            <ul className="land-micro">
              <li>
                {c.hero.from} {new Intl.NumberFormat("fr-MA").format(FROM_PRICE)} MAD
              </li>
              <li>{c.hero.noLogin}</li>
              <li>{c.hero.split}</li>
            </ul>
          </div>

          {/* the wall: a drum of twelve real captures, turning on its own */}
          <div className="land-wall" role="img" aria-label={c.hero.stageAria}>
            <span className="land-wall-beam" aria-hidden />
            <span className="land-wall-glow" aria-hidden />
            <div className="land-wall-spin" aria-hidden>
              {WALL.map((panel, index) => (
                <figure className="land-panel" key={panel.id} style={{ "--i": index } as React.CSSProperties}>
                  <img
                    src={panel.src}
                    alt=""
                    width={1200}
                    height={750}
                    loading={index < 3 ? "eager" : "lazy"}
                    decoding="async"
                  />
                  <figcaption>{INSIDE[lang].rooms[panel.id]?.name ?? panel.id}</figcaption>
                </figure>
              ))}
            </div>
            <span className="land-wall-floor" aria-hidden />
          </div>
          <p className="land-stage-note">{c.hero.stageNote}</p>

          {/* the three columns of the reference layout, filled with facts this studio can prove */}
          <ul className="land-stage-features">
            {c.hero.features.map((feature) => (
              <li key={feature.title}>
                <h2>{feature.title}</h2>
                <p>{feature.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* the delivery sheet: what arrives, what it costs, how long. It used to sit beside the
            headline; under the wall it reads as the price tag a client looks for straight after the
            picture, and it is the only place on the first screen that gives real money. */}
        <aside className="land-sheet land-sheet--wide" aria-label={c.hero.sheetTitle}>
          <div className="land-sheet-top">
            <span>{c.hero.sheetTitle}</span>
            <span className="land-sheet-ref">{c.hero.sheetRef}</span>
          </div>
          <ul>
            {leads.map(({ id, service }) => (
              <li key={id}>
                <div className="land-sheet-row">
                  <strong>{c.offers[id].name}</strong>
                  <b>{priceIn(lang, service.price)}</b>
                </div>
                <p>{c.offers[id].line}</p>
                <div className="land-sheet-meta">
                  {c.offers[id].delivery.slice(0, 2).map((item) => (
                    <span key={item}>· {item}</span>
                  ))}
                </div>
                <div className="land-sheet-foot">
                  <span>{c.offers[id].days}</span>
                  <Link href={`/services#${id}`}>{c.hero.sheetAsk}</Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="land-sheet-last">
            <span>{c.hero.sheetMore}</span>
            <Link href="/services">{c.hero.sheetSeeAll}</Link>
          </div>
        </aside>

        {/* ── the studio, in one picture, then the same thing in screenshots ── */}
        <section className="land-art" id="visite">
          <figure className="land-art-hero">
            <img
              src="/landing/hero-studio.webp"
              srcSet="/landing/hero-studio-sm.webp 760w, /landing/hero-studio.webp 1400w"
              sizes="(max-width: 900px) 100vw, 1100px"
              width={1400}
              height={764}
              alt={c.art.heroAlt}
              loading="lazy"
              decoding="async"
            />
            <figcaption>{c.art.heroCap}</figcaption>
          </figure>

          <div className="land-art-two">
            <figure>
              {/* drawn in code and moving: no image file, no script — the same scene the reference
                  showed, built from this page's own colours */}
              <RoomsArt label={c.art.roomsAlt} />
              <figcaption>
                <b>{c.art.roomsBold}</b> {c.art.roomsCap}
              </figcaption>
            </figure>
            <figure>
              <AgentsArt label={c.art.agentsAlt} />
              <figcaption>
                <b>{c.art.agentsBold}</b> {c.art.agentsCap}
              </figcaption>
            </figure>
          </div>

          <p className="land-art-link">
            <Link href="/inside">{c.art.link}</Link>
          </p>
        </section>

        {/* ── three ways to start ─────────────────────────────────────────
            Asked for by name. Three doors, each with the scene it actually opens on, and the price of
            looking written on the card: two are zero, the third is the only one that costs anything. */}
        <section className="land-starts" id="commencer" aria-label={c.starts.title}>
          <header className="land-starts-head">
            <span className="land-kicker">{c.starts.kicker}</span>
            <h2>{c.starts.title}</h2>
            <p>{c.starts.note}</p>
          </header>
          <ul className="land-start-grid">
            {c.starts.cards.map((card, index) => {
              const Scene = [StartTry, StartTour, StartOrder][index] ?? StartTry;
              const paid = index === 2;
              return (
                <li key={card.n} className={`land-start${paid ? " land-start--paid" : ""}`}>
                  <span className="land-start-scene" aria-hidden>
                    <Scene label="" />
                  </span>
                  <div className="land-start-body">
                    <span className="land-start-n">{card.n}</span>
                    <h3>{card.name}</h3>
                    <p>{card.text}</p>
                  </div>
                  <div className="land-start-foot">
                    <span className="land-start-cost">
                      <b>{card.cost.split(" · ")[0]}</b>
                      {card.cost.includes(" · ") ? ` · ${card.cost.split(" · ")[1]}` : ""}
                    </span>
                    <Link href={card.href} className="land-start-go">
                      {card.cta} <span aria-hidden className="land-go-arrow">&#8594;</span>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="land-proof" aria-label={c.proofAria}>
          {c.proof.map((item) => (
            <div key={item.label} className="land-proof-cell">
              <b>{item.value}</b>
              <span>{item.label}</span>
              <i>{item.note}</i>
            </div>
          ))}
        </section>

        {/* ── what arrives ─────────────────────────────────────────────── */}
        <section className="land-section" id="livraison">
          <header className="land-section-head">
            <span className="land-kicker">{c.delivery.kicker}</span>
            <h2>{c.delivery.title}</h2>
            <p>{c.delivery.lead}</p>
          </header>

          <div className="land-offers">
            {leads.map(({ id, service }, index) => (
              <article key={id} className="land-offer" data-lead={index === 0}>
                <div className="land-offer-top">
                  <span className="land-offer-n">{String(index + 1).padStart(2, "0")}</span>
                  <h3>{c.offers[id].name}</h3>
                  <span className="land-offer-price">{priceIn(lang, service.price)}</span>
                </div>
                <p className="land-offer-line">{c.offers[id].line}</p>
                <ul>
                  {c.offers[id].delivery.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <p className="land-offer-who">{c.offers[id].whoFor}</p>
                <div className="land-offer-foot">
                  <span className="land-offer-days">{c.offers[id].days}</span>
                  {service.proof.map((link, proofIndex) => (
                    <Link key={link.href} href={link.href} className="land-offer-proof">
                      {c.offers[id].proof[proofIndex] ?? link.label}
                    </Link>
                  ))}
                  <Link href={`/services#${id}`} className="land-offer-ask">
                    {c.delivery.ask}
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <p className="land-more">
            {c.delivery.moreA} <Link href="/services">{c.delivery.moreLink}</Link>
            {c.delivery.moreB}
          </p>
        </section>

        {/* ── how it works ─────────────────────────────────────────────── */}
        <section className="land-section land-steps" id="comment">
          <header className="land-section-head">
            <span className="land-kicker">{c.steps.kicker}</span>
            <h2>{c.steps.title}</h2>
          </header>
          <div className="land-step-grid">
            {c.steps.items.map((step) => (
              <div key={step.n} className="land-step">
                <span className="land-step-n">{step.n}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── proof, running ───────────────────────────────────────────── */}
        <section className="land-section land-try" id="essayer">
          <header className="land-section-head">
            <span className="land-kicker">{c.try.kicker}</span>
            <h2>{c.try.title}</h2>
            <p>
              {c.try.leadA} <code>ls</code> {c.try.leadB} <code>audit votre-site.ma</code> {c.try.leadC}
            </p>
          </header>
          <TerminalClient variant="embed" />
          <div className="land-try-links">
            <Link href="/content">
              <b>{c.try.links[0].b}</b>
              <span>{c.try.links[0].span}</span>
            </Link>
            <Link href="/agents">
              <b>{c.try.links[1].b}</b>
              <span>{c.try.links[1].span}</span>
            </Link>
            <Link href="/diagram">
              <b>{c.try.links[2].b}</b>
              <span>{c.try.links[2].span}</span>
            </Link>
          </div>
        </section>

        {/* ── honesty ──────────────────────────────────────────────────── */}
        <section className="land-section land-honest" id="limites">
          <header className="land-section-head">
            <span className="land-kicker">{c.honest.kicker}</span>
            <h2>{c.honest.title}</h2>
            <p>{c.honest.lead}</p>
          </header>
          <div className="land-honest-grid">
            {c.honest.items.map((item) => (
              <div key={item.title} className="land-honest-cell">
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── the studio behind it ─────────────────────────────────────── */}
        <section className="land-section" id="studio">
          <header className="land-section-head">
            <span className="land-kicker">{c.studio.kicker}</span>
            <h2>{c.studio.title}</h2>
            <p>{c.studio.lead}</p>
          </header>
          <div className="land-try-links">
            <Link href="/content">
              <b>{c.studio.links[0].b}</b>
              <span>{c.studio.links[0].span}</span>
            </Link>
            <Link href="/terminal">
              <b>{c.studio.links[1].b}</b>
              <span>{c.studio.links[1].span}</span>
            </Link>
            <Link href="/diagram">
              <b>{c.studio.links[2].b}</b>
              <span>{c.studio.links[2].span}</span>
            </Link>
          </div>
        </section>

        <div className="land-catalog">
          <Hub
            id="catalogue"
            kicker={c.catalogue.kicker}
            title={c.catalogue.title}
            lead={c.catalogue.lead}
          />
        </div>

        {/* ── the SaaS side, kept but quieter ──────────────────────────── */}
        <section className="land-section land-plans" id="prix">
          <header className="land-section-head">
            <span className="land-kicker">{c.plans.kicker}</span>
            <h2>{c.plans.title}</h2>
            <p>
              {c.plans.leadA} {formatTokens(pricing.signupBonus)} {c.plans.leadB}
            </p>
          </header>
          <PlansSlider
            labels={{ region: c.plans.region, prev: c.plans.prev, next: c.plans.next, goto: c.plans.goto, of: c.plans.of }}
            slides={planSlides}
          />
        </section>

        {/* ── faq ──────────────────────────────────────────────────────── */}
        <section className="land-section land-faq" id="faq">
          <header className="land-section-head">
            <span className="land-kicker">{c.faq.kicker}</span>
            <h2>{c.faq.title}</h2>
          </header>
          <div className="land-faq-list">
            {c.faq.items.map((item) => (
              <details key={item.q}>
                <summary>
                  {item.q}
                  <span aria-hidden>+</span>
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ── the close ────────────────────────────────────────────────── */}
        <section className="land-close">
          <div className="land-close-mascot" dangerouslySetInnerHTML={{ __html: mascotSvg({ state: "work", colour: "zin", size: 96 }) }} />
          <div>
            <h2>{c.close.title}</h2>
            <p>{c.close.lead}</p>
          </div>
          <div className="land-close-actions">
            <Link href="/services#demande" className="land-cta">
              {c.close.cta}
              <span aria-hidden>→</span>
            </Link>
            <Link href="/services" className="land-ghost">
              {c.close.ghost}
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter lang={lang} />
    </div>
  );
}
