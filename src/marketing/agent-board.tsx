import Link from "next/link";

import type { Lang } from "@/i18n/lang";
import type { AgentCopy } from "./agent-copy";

/* ZIN AI AGENT — le plateau.
 *
 * La composition reprend celle d'une affiche : un titre énorme, une ligne qui le qualifie, et au
 * milieu un noyau qui brille d'où partent six rayons, chacun vers une capacité numérotée. Ce qui
 * n'est PAS repris de l'affiche : les promesses. Chaque carte porte trois lignes — ce qu'elle fait,
 * la preuve (un lien vers la page qui le montre), et **ce qu'elle ne fait pas**. Une carte sans sa
 * troisième ligne serait de la publicité ; ici c'est une fiche technique.
 *
 * Rien de tout ça n'est une image : les cartes sont du texte réel, indexable, lisible sans
 * JavaScript, et le noyau est un dessin SVG. Le rendu suit `prefers-reduced-motion` — les halos
 * s'arrêtent, le reste reste lisible.
 */

export function AgentBoard({
  copy,
  lang,
  counts,
}: {
  copy: AgentCopy;
  lang: Lang;
  /** les quatre nombres, comptés au rendu dans le dépôt — jamais écrits à la main */
  counts: number[];
}) {
  /* `dirOf` vit dans un module client (il sert la bascule de langue) : ici, côté serveur, la règle
     est la même et tient en une ligne — l'arabe est la seule langue de droite à gauche du site. */
  const rtl = lang === "ar";
  return (
    <div className="zag" dir={rtl ? "rtl" : "ltr"} lang={lang} data-lang={lang}>
      {/* ── l'affiche ─────────────────────────────────────────────────────────────────────────── */}
      <header className="zag-poster">
        <span className="zag-grid" aria-hidden />
        <span className="zag-halo" aria-hidden />
        <div className="zag-poster-inner">
          <p className="zag-eyebrow">
            <span className="zag-pulse" aria-hidden />
            {copy.eyebrow}
          </p>
          <h1 className="zag-title">
            <span className="zag-title-a">{copy.titleA}</span>{" "}
            <span className="zag-title-b">{copy.titleB}</span>
          </h1>
          <p className="zag-tagline">{copy.tagline}</p>
          <p className="zag-lead">{copy.lead}</p>
          <div className="zag-actions">
            <Link href="/signup" className="zag-btn">
              {copy.ctaPrimary}
              <span aria-hidden>→</span>
            </Link>
            <Link href="/echelle" className="zag-btn zag-btn--ghost">
              {copy.ctaGhost}
            </Link>
          </div>
        </div>

        {/* le noyau : un dessin, pas une image à charger */}
        <div className="zag-core" aria-hidden>
          <svg viewBox="0 0 200 200" role="presentation" focusable="false">
            <defs>
              <radialGradient id="zag-core-fill" cx="50%" cy="42%" r="62%">
                <stop offset="0%" stopColor="#eaffb0" />
                <stop offset="45%" stopColor="#a3e635" />
                <stop offset="100%" stopColor="#3f6212" />
              </radialGradient>
            </defs>
            <circle cx="100" cy="100" r="74" fill="none" stroke="rgba(163,230,53,0.28)" strokeWidth="1" />
            <circle cx="100" cy="100" r="60" fill="none" stroke="rgba(163,230,53,0.45)" strokeWidth="1.2" strokeDasharray="4 7" />
            <circle cx="100" cy="100" r="44" fill="url(#zag-core-fill)" opacity="0.9" />
            <path d="M100 74l6 16 16 6-16 6-6 16-6-16-16-6 16-6z" fill="#0b1005" opacity="0.55" />
          </svg>
          <span className="zag-core-name">{copy.coreName}</span>
          <span className="zag-core-role">{copy.coreRole}</span>
        </div>
        <p className="zag-core-note">{copy.coreNote}</p>
      </header>

      {/* ── les six capacités ─────────────────────────────────────────────────────────────────── */}
      <section className="zag-caps" id="capacites" aria-labelledby="zag-caps-title">
        <div className="zag-sec-head">
          <h2 id="zag-caps-title">{copy.cardsTitle}</h2>
          <p>{copy.cardsLead}</p>
        </div>
        <ol className="zag-cards">
          {copy.cards.map((card) => (
            <li className="zag-card" key={card.n}>
              <div className="zag-card-top">
                <span className="zag-n" aria-hidden>
                  {card.n}
                </span>
                <div>
                  <h3>{card.name}</h3>
                  <p className="zag-line">{card.line}</p>
                </div>
              </div>
              <p className="zag-does">
                <b className="zag-tag">{lang === "ar" ? "ما يفعله" : lang === "en" ? "What it does" : "Ce qu'il fait"}</b>
                {card.does}
              </p>
              <p className="zag-cannot">
                <b className="zag-tag zag-tag--no">{lang === "ar" ? "ما لا يفعله" : lang === "en" ? "What it cannot" : "Ce qu'il ne fait pas"}</b>
                {card.cannot}
              </p>
              <div className="zag-card-foot">
                <span className="zag-badge">{card.badge}</span>
                <Link href={card.href} className="zag-open">
                  {lang === "ar" ? "افتح" : lang === "en" ? "Open" : "Ouvrir"} <span aria-hidden>→</span>
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── la bande : ce qui ne bouge pas d'une carte à l'autre ─────────────────────────────── */}
      <section className="zag-band" aria-label={copy.bandTitle}>
        <h2 className="zag-band-title">{copy.bandTitle}</h2>
        <ul>
          {copy.band.map((item) => (
            <li key={item.label}>
              <b>{item.label}</b>
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ── les nombres, comptés au rendu ────────────────────────────────────────────────────── */}
      <section className="zag-numbers" aria-label={copy.numbersLabel}>
        <ul>
          {copy.numbers.map((entry, index) => (
            <li key={entry.label}>
              <Link href={entry.href}>
                <b>{counts[index] ?? "—"}</b>
                <span>{entry.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="zag-numbers-note">{copy.numbersLabel}</p>
      </section>

      {/* ── les trois temps ──────────────────────────────────────────────────────────────────── */}
      <section className="zag-how">
        <div className="zag-sec-head">
          <h2>{copy.howTitle}</h2>
          <p>{copy.howLead}</p>
        </div>
        <ol className="zag-steps">
          {copy.steps.map((step) => (
            <li key={step.n}>
              <span className="zag-step-n" aria-hidden>
                {step.n}
              </span>
              <h3>{step.name}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── les refus ────────────────────────────────────────────────────────────────────────── */}
      <section className="zag-limits" aria-labelledby="zag-limits-title">
        <h2 id="zag-limits-title">{copy.limitsTitle}</h2>
        <p className="zag-limits-lead">{copy.limitsLead}</p>
        <ul>
          {copy.limits.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <Link href="/perimetre" className="zag-btn zag-btn--ghost">
          {lang === "ar" ? "النطاق الكامل" : lang === "en" ? "The full scope" : "Le périmètre complet"}
        </Link>
      </section>

      {/* ── la sortie ────────────────────────────────────────────────────────────────────────── */}
      <section className="zag-close">
        <h2>{copy.closeTitle}</h2>
        <p>{copy.closeLead}</p>
        <Link href="/signup" className="zag-btn">
          {copy.closeCta}
          <span aria-hidden>→</span>
        </Link>
      </section>
    </div>
  );
}
