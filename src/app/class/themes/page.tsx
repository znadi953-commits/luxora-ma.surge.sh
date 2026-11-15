import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { DECK_THEMES, themeStyle, type DeckTheme } from "@/class/themes";

import "@/app-shell/shell.css";
import "@/class-ui/themes.css";

export const metadata: Metadata = {
  title: "Deck styles · every class, in a look you chose",
  description:
    "Seven deck styles for the class builder: each card is a real first slide drawn from the same stylesheet the deck is built with, and one click starts a class in it.",
  robots: { index: false, follow: false },
};

/* A template gallery, done the way this studio does things.
 *
 * A template site sells the *look* — choose it first, see a real slide, then generate. The class
 * builder here hard-coded one dark navy style for every subject: a lesson about coffee and a lesson
 * about Quran memorisation looked the same. So the styles are now data (src/class/themes.ts), and
 * this page is the catalogue.
 *
 * The preview is not a screenshot and not a mock: `themeVars()` is the same function the deck's own
 * stylesheet reads, and the slide below is the same markup. If a style changes, this page changes —
 * there is nothing to keep in sync, which is the failure mode of every template gallery.
 *
 * Honest note, printed on the page too: the styles are CSS, not PowerPoint master slides. The .pptx
 * download carries the background and the accent colour; the type and the rhythm are the deck's.
 */

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const value = hex.replace("#", "");
    const parts = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
    const [r, g, bl] = parts.map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [light, dark] = [lum(a), lum(b)].sort((x, y) => y - x);
  return Math.round(((light! + 0.05) / (dark! + 0.05)) * 10) / 10;
}

function Preview({ theme }: { theme: DeckTheme }) {
  return (
    <div className="dt-slide" style={themeStyle(theme)}>
      <div className="dt-frame">
        <span className="dt-kicker">leçon 03</span>
        <h3 className="dt-title">Comment calculer un prix qui rapporte</h3>
        <ul className="dt-list">
          <li>Prix = coût + marge</li>
          <li>30 % de marge suffit au départ</li>
          <li>Ajoutez la livraison, ou offrez-la</li>
        </ul>
        <div className="dt-board">cost 40 + margin 12 = 52 DH</div>
        <p className="dt-note">Le prof : je t’explique avec l’exemple d’une petite boutique.</p>
      </div>
      <div className="dt-bar"><i /></div>
    </div>
  );
}

export default function DeckThemesPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="class" />
      <main className="dt">
        <header className="dt-hero">
          <p className="dt-kicker-line">styles de leçon · deck styles</p>
          <h1>
            Une leçon commence par <em>la forme</em>, avant les mots.
          </h1>
          <p>
            Sept styles. Chaque carte ci-dessous est <b>la vraie première diapositive</b> — dessinée avec le
            même CSS que le deck, pas une image. Choisissez-en un, l’agent construit la leçon entière dessus,
            et le téléchargement (.pptx) reprend la même toile de fond et la même couleur.
          </p>
        </header>

        <div className="dt-grid">
          {DECK_THEMES.map((theme) => (
            <article key={theme.id} className="dt-card">
              <Preview theme={theme} />
              <div className="dt-meta">
                <div className="dt-head">
                  <h2>{theme.nameAr}</h2>
                  <span>{theme.name}</span>
                  {theme.id === "midnight" ? <b className="dt-tag">par défaut</b> : null}
                </div>
                <p className="dt-why">{theme.noteAr}</p>
                <div className="dt-specs">
                  <span title="Contraste du texte sur le fond">contrast {contrast(theme.ink, theme.bg)}:1</span>
                  <span>{theme.bg}</span>
                  <span>{theme.accent}</span>
                  <span>{theme.head.split(",")[0]!.replace(/"/g, "")}</span>
                </div>
                <Link className="dt-cta" href={`/class?theme=${theme.id}`}>
                  Commencer une leçon dans ce style →
                </Link>
              </div>
            </article>
          ))}
        </div>

        <p className="dt-foot">
          <b>Pour être franc :</b> les styles sont du CSS — pas des masques PowerPoint. Le téléchargement
          reprend la toile de fond et la couleur principale ; la police et la mise en page restent celles du
          web. L’agent choisit le style d’après le sujet sauf si vous imposez le vôtre (argent → cahier,
          santé → cabinet, design → studio).{" "}
          <Link href="/brain">La bibliothèque</Link> · <Link href="/class">Construire une leçon</Link>
        </p>
      </main>
    </div>
  );
}
