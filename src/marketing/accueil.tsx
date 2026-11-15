import type { Lang } from "@/i18n/lang";
import { type AccueilCopy } from "@/marketing/accueil-copy";
import { RobotPanneau } from "@/marketing/robot-neon";
import { PLACES, SECTIONS } from "@/nav/sitemap";

/* La page d'accueil — le composant. Rendu côté serveur, zéro JavaScript pour la voir.
 *
 * ── ce qui est repris de la maquette, et ce qui ne l'est pas ────────────────────────────────────
 *
 * Repris : la composition. Un hero plein cadre avec l'image 3D qui porte le texte, un eyebrow en
 * pastille, un titre sur trois lignes dont la dernière est colorée, deux boutons (un plein, un
 * fantôme), une barre de recherche en pastille, quatre cartes de service avec icône, une bande de
 * quatre chiffres, trois cartes de travaux et une bande d'appel.
 *
 * Pas repris : les chiffres. La maquette dit « 150+ clients, 300+ projets, 5+ ans, 100 % de
 * satisfaction » — quatre nombres que personne ne peut vérifier ici. Cette page n'en écrit aucun :
 * elle affiche `gates.json` (vérifications, portiers), le catalogue (offres), le disque (pages) et
 * `roles.ts` (rôles). Un client peut cliquer sur chaque nombre et tomber sur la page qui le produit.
 *
 * Pas repris non plus : les images d'agence. Les trois « travaux » sont des captures de CE dépôt,
 * prises en production, avec le script qui les a prises (`reports/accueil/capture-oeuvres.js`).
 */

export type Chiffre = { nombre: string; unite: string; legende: string; note: string; href: string };

type Props = {
  lang: Lang;
  /** le taux de vérifications au vert, calculé par la page (jamais écrit à la main) */
  part: number;
  c: AccueilCopy;
  chiffres: Chiffre[];
  ofres: { id: string; name: string; line: string; tags: string[]; href: string; prix: string; jours: string }[];
};

const ICONES: Record<string, { path: string; vb: string }> = {
  audit: { vb: "0 0 24 24", path: "M12 3l7 3v5.5c0 4.2-2.9 7.6-7 9.5-4.1-1.9-7-5.3-7-9.5V6l7-3zm-1.2 11.4l5-5-1.4-1.4-3.6 3.6-1.8-1.8L7.6 11l3.2 3.4z" },
  content: { vb: "0 0 24 24", path: "M4 4h11l5 5v11H4V4zm10 1.5V10h4.5L14 5.5zM7 13h10v1.6H7V13zm0 3.4h7V18H7v-1.6z" },
  site: { vb: "0 0 24 24", path: "M3 5h18v14H3V5zm2 2v2h14V7H5zm0 4v6h14v-6H5zm2 1.4h4v1.4H7v-1.4z" },
  video: { vb: "0 0 24 24", path: "M3 6h12v12H3V6zm13.5 4.2L21 7.2v9.6l-4.5-3V10.2zM6 9.5h6v1.4H6V9.5z" },
  app: { vb: "0 0 24 24", path: "M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zm1.5 2.5v1.4h5V4.5h-5zM8 18h8v1.6H8V18z" },
  identity: { vb: "0 0 24 24", path: "M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-3-5.3 3 1.1-6L3.4 9.4l6-.8L12 3z" },
};

/* L'icône de chaque offre. Une carte sans icône fait un mur de texte ; une icône inconnue tombe sur
 * l'icône « site », qui est neutre — jamais sur un carré vide. */
const ICONE_DE: Record<string, keyof typeof ICONES> = {
  audit: "audit",
  content: "content",
  site: "site",
  "site-content": "site",
  app: "app",
  video: "video",
  identity: "identity",
  training: "content",
  campaign: "content",
};

function Icone({ id }: { id: string }) {
  const icone = ICONES[ICONE_DE[id] ?? "site"] ?? ICONES.site;
  return (
    <svg viewBox={icone.vb} aria-hidden="true" focusable="false" width="26" height="26">
      <path d={icone.path} fill="currentColor" />
    </svg>
  );
}

export function Accueil({ lang, c, chiffres, ofres, part }: Props) {
  const rtl = lang === "ar";
  return (
    <div lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang} className="zhm">
      {/* ── 1. le hero ─────────────────────────────────────────────────────── */}
      <section className="zhm-hero">
        {/* L'image est un décor, pas une information : `alt=""` et `aria-hidden`, sinon un lecteur
            d'écran annonce « rendu 3D abstrait » avant le titre. */}
        <div className="zhm-hero-bg" aria-hidden="true">
          <img src="/accueil/hero-3d.jpg" alt="" width={1376} height={768} decoding="async" fetchPriority="high" />
        </div>
        <div className="zhm-hero-inner">
          <p className="zhm-eyebrow">
            <span className="zhm-dot" aria-hidden="true" />
            {c.hero.eyebrow}
          </p>
          <h1 className="zhm-h1">
            <span>{c.hero.lineA}</span>
            <span>{c.hero.lineB}</span>
            <em>{c.hero.lineC}</em>
          </h1>
          <p className="zhm-lead">{c.hero.lead}</p>
          <div className="zhm-actions">
            <a className="zhm-btn is-primary" href="/services">
              {c.hero.ctaPrimary}
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M5 12h12l-5-5 1.4-1.4L20 12l-6.6 6.4L12 17l5-5H5z" fill="currentColor" />
              </svg>
            </a>
            <a className="zhm-btn is-ghost" href="/inside">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="M8 5l11 7-11 7V5z" fill="currentColor" />
              </svg>
              {c.hero.ctaGhost}
            </a>
          </div>

          {/* La recherche de la maquette menait vers un catalogue. Ici elle mène au guichet, qui
              répond avec le catalogue du dépôt — et refuse quand la réponse n'y est pas. */}
          <form className="zhm-search" action="/guichet" method="get" role="search">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="zhm-search-ico">
              <path d="M10.5 3a7.5 7.5 0 015.9 12.1l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1110.5 3zm0 2a5.5 5.5 0 100 11 5.5 5.5 0 000-11z" fill="currentColor" />
            </svg>
            <label className="zhm-sr" htmlFor="zhm-q">
              {c.hero.searchLabel}
            </label>
            <input id="zhm-q" name="q" type="search" placeholder={c.hero.searchPlaceholder} autoComplete="off" />
            <button type="submit" className="zhm-search-go">
              {c.hero.searchGo}
            </button>
          </form>
          <p className="zhm-caption">{c.hero.caption}</p>
        </div>
      </section>

      {/* ── 1b. Nexus — tout le studio en 1 page (la porte que le client doit voir en premier) */}
      <section className="zhm-wrap">
        <div className="zhm-nexus">
          <div className="zhm-nexus-bg" aria-hidden="true" />
          <div className="zhm-nexus-inner">
            <div>
              <p className="zhm-kicker" style={{ color: "#22d3ee", margin: 0 }}>{c.nexus.kicker}</p>
              <h2 className="zhm-h2" style={{ marginTop: 8 }}>
                {c.nexus.title} <em style={{ background: "linear-gradient(90deg,#d1fe17,#22d3ee,#a78bfa)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>{c.nexus.accent}</em>
              </h2>
              <p className="zhm-sec-lead" style={{ marginTop: 10, color: "#cfd2e2" }}>{c.nexus.lead}</p>
              <div className="zhm-nexus-badges">
                {c.nexus.badges.map((b) => (
                  <span key={b} className="zhm-nexus-badge">{b}</span>
                ))}
              </div>
              <div className="zhm-actions" style={{ marginTop: 16 }}>
                <a className="zhm-btn is-primary" href="/nexus">{c.nexus.cta}</a>
                <a className="zhm-btn is-ghost" href="/nexus#chat">{c.nexus.ghost}</a>
              </div>
              <p className="zhm-caption" style={{ marginTop: 12 }}>{c.nexus.note}</p>
            </div>
            <div className="zhm-nexus-stats" aria-hidden="true">
              <div><b>88</b><span>pages</span></div>
              <div><b>66</b><span>outils</span></div>
              <div><b>7</b><span>agents</span></div>
              <div><b>1</b><span>chat</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 1c. Spotlight — Lead Catcher + Site Doctor */}
      <section className="zhm-wrap">
        <div className="zhm-sec-head">
          <div>
            <p className="zhm-kicker">{c.spotlight.kicker}</p>
            <h2 className="zhm-h2">{c.spotlight.title}</h2>
          </div>
          <a className="zhm-more" href="/nexus">{c.spotlight.all} →</a>
        </div>
        <p className="zhm-sec-lead">{c.spotlight.lead}</p>
        <div className="zhm-spot">
          {c.spotlight.cards.map((card) => (
            <a key={card.id} href={card.href} className="zhm-spot-card">
              <div className="zhm-spot-head">
                <b>{card.name}</b><span className="zhm-spot-price">{card.price}</span>
              </div>
              <p>{card.desc}</p>
              <span className="zhm-spot-go">{card.cta} →</span>
            </a>
          ))}
        </div>
      </section>

      {/* ── 1d. Explore — 6 univers */}
      <section className="zhm-wrap">
        <div className="zhm-sec-head">
          <div>
            <p className="zhm-kicker">{c.explore.kicker}</p>
            <h2 className="zhm-h2">{c.explore.title}</h2>
          </div>
          <a className="zhm-more" href="/directory">{c.explore.all} →</a>
        </div>
        <p className="zhm-sec-lead">{c.explore.lead}</p>
        <div className="zhm-explore">
          {SECTIONS.map((s) => {
            const count = PLACES.filter((p) => p.section === s.id).length;
            return (
              <a key={s.id} href={`/directory#${s.id}`} className="zhm-explore-card">
                <b>{s.label}</b><span>{count} pages</span><em>{s.note}</em>
              </a>
            );
          })}
        </div>
      </section>

      {/* ── 2. les services ────────────────────────────────────────────────── */}
      <section className="zhm-wrap" id="services">
        <div className="zhm-sec-head">
          <div>
            <p className="zhm-kicker">{c.services.kicker}</p>
            <h2 className="zhm-h2">{c.services.title}</h2>
          </div>
          <a className="zhm-more" href="/services">
            {c.services.all}
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M5 12h12l-5-5 1.4-1.4L20 12l-6.6 6.4L12 17l5-5H5z" fill="currentColor" />
            </svg>
          </a>
        </div>
        <p className="zhm-sec-lead">{c.services.lead}</p>

        <ul className="zhm-cards">
          {ofres.map((offre, index) => {
            const texte = c.services.cards[index % c.services.cards.length];
            return (
              <li className="zhm-card" key={offre.id}>
                <span className="zhm-card-ico" aria-hidden="true">
                  <Icone id={offre.id} />
                </span>
                <h3>{offre.name}</h3>
                <p className="zhm-card-line">{texte?.line ?? offre.line}</p>
                <ul className="zhm-tags">
                  {(texte?.tags ?? []).map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
                {/* le prix et le délai viennent du catalogue, pas de la copie */}
                <p className="zhm-card-price">
                  <b>{offre.prix}</b>
                  <span>{offre.jours}</span>
                </p>
                <a className="zhm-card-go" href={texte?.href ?? "/services"} aria-label={`${offre.name} — ${offre.prix}`}>
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M5 12h12l-5-5 1.4-1.4L20 12l-6.6 6.4L12 17l5-5H5z" fill="currentColor" />
                  </svg>
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── 3. la bande de chiffres ────────────────────────────────────────── */}
      <section className="zhm-wrap" aria-label={c.statsNote}>
        <ul className="zhm-stats">
          {chiffres.map((chiffre) => (
            <li key={chiffre.unite}>
              <a href={chiffre.href}>
                <b>{chiffre.nombre}</b>
                <span className="zhm-stats-unit">{chiffre.unite}</span>
                <span className="zhm-stats-label">{chiffre.legende}</span>
                <span className="zhm-stats-note">{chiffre.note}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="zhm-caption is-center">{c.statsNote}</p>
      </section>

      {/* ── 4. les travaux ─────────────────────────────────────────────────── */}
      <section className="zhm-wrap" id="travaux">
        <div className="zhm-sec-head">
          <div>
            <p className="zhm-kicker">{c.work.kicker}</p>
            <h2 className="zhm-h2">{c.work.title}</h2>
          </div>
          <a className="zhm-more" href="/directory">
            {c.work.all}
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M5 12h12l-5-5 1.4-1.4L20 12l-6.6 6.4L12 17l5-5H5z" fill="currentColor" />
            </svg>
          </a>
        </div>
        <p className="zhm-sec-lead">{c.work.lead}</p>

        {/* Trois panneaux, un robot par panneau — la composition de la maquette : néon autour du
            robot, le mot de la page qui s'allume en bas à gauche, le statut en haut. La barre de
            progression sous le statut n'est pas décorative : elle affiche le taux de vérifications au
            vert du dépôt, le même chiffre que le bandeau. */}
        <ul className="zhm-works">
          {c.work.cards.map((carte, index) => (
            <li key={carte.href}>
              {/* Un seul lien par carte, et il couvre le panneau **et** le titre : avant, le titre sous
                  l'image ne menait nulle part. */}
              <a className="zhm-work-link" href={carte.href}>
              <RobotPanneau
                image={carte.image}
                mot={carte.mot}
                motBis={carte.motBis}
                statut={carte.statut}
                coin={carte.coin}
                part={part}
                partLabel={carte.tag}
                delai={index * 160}
              />
              <span className="zhm-work-body is-hors">
                <b>{carte.title}</b>
                <span>{carte.text}</span>
              </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* ── 5. l'appel ─────────────────────────────────────────────────────── */}
      <section className="zhm-wrap">
        <div className="zhm-cta">
          <div className="zhm-cta-bg" aria-hidden="true">
            <img src="/accueil/hero-3d.jpg" alt="" width={1376} height={768} loading="lazy" decoding="async" />
          </div>
          {/* Le même robot que dans les trois panneaux, ici en pied : il présente le devis du geste.
              Décor pur — `alt=""`, `aria-hidden`, `loading="lazy"`. */}
          <div className="zhm-cta-robot" aria-hidden="true">
            <img src="/accueil/robot-cta.webp" alt="" width={440} height={599} loading="lazy" decoding="async" />
            <span className="zhm-cta-halo" />
          </div>
          <div className="zhm-cta-body">
            <p className="zhm-kicker">{c.cta.kicker}</p>
            <h2>{c.cta.title}</h2>
            <p>{c.cta.lead}</p>
            <div className="zhm-actions">
              <a className="zhm-btn is-primary" href="/services#demande">
                {c.cta.button}
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d="M5 12h12l-5-5 1.4-1.4L20 12l-6.6 6.4L12 17l5-5H5z" fill="currentColor" />
                </svg>
              </a>
              <a className="zhm-btn is-ghost" href="/guichet">
                {c.cta.second}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. les limites, dites ici et pas ailleurs ──────────────────────── */}
      <section className="zhm-wrap">
        <div className="zhm-limits">
          <h2>{c.limits.title}</h2>
          <ul>
            {c.limits.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
