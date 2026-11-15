"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/* Le panneau de travail — un robot, un contour néon qui se trace, et le mot de la page qui s'allume.
 *
 * ── ce qui bouge, et ce qui ne bouge pas ────────────────────────────────────────────────────────
 *
 * Le robot est une image fixe (un rendu, pas un moteur 3D) : porter un moteur 3D pour trois panneaux
 * coûterait des centaines de kilo-octets et une seconde et demie de calcul, sur une page dont tout le
 * reste est calculé côté serveur. Ce qui est animé ici, c'est **le cadre** : le contour néon se trace
 * autour de l'image quand le panneau entre à l'écran, le mot s'allume, la grille de fond respire une
 * fois. C'est du CSS et un `IntersectionObserver` — 30 lignes, aucun paquet.
 *
 * ── les trois règles tenues ────────────────────────────────────────────────────────────────────
 *
 *   1. `prefers-reduced-motion` : si la personne a demandé que rien ne bouge, tout est déjà à l'état
 *      final — pas d'animation raccourcie, pas d'animation du tout.
 *   2. Sans JavaScript, le panneau est **complet** : `data-vu` est posé sur le serveur quand le
 *      composant est rendu côté serveur, et l'observateur ne fait que rejouer. Une page qui ne montre
 *      son contenu qu'après hydratation est une page vide pour un moteur de recherche.
 *   3. L'image est un décor : `alt=""` + `aria-hidden`. Le texte du panneau est du vrai texte, lisible
 *      et sélectionnable — pas une image avec des mots dessus.
 */

export type RobotPanneauProps = {
  image: string;
  /** le mot qui s'allume, en gros, en bas à gauche — comme la maquette (« Blockchain / AI ») */
  mot: string;
  /** la deuxième ligne du mot, plus petite */
  motBis?: string;
  /** le paragraphe de coin, en bas à droite : ce que la page fait, en une phrase */
  coin: string;
  /** la ligne de statut en haut à gauche */
  statut: string;
  /** la valeur de la barre de progression, 0–100 : elle est **calculée** par la page, pas décorative */
  part: number;
  partLabel: string;
  /** le décalage de l'animation, en ms : trois panneaux qui s'allument en même temps font un clignotant */
  delai?: number;
};

export function RobotPanneau(props: RobotPanneauProps) {
  const { image, mot, motBis, coin, statut, part, partLabel, delai = 0 } = props;
  const ref = useRef<HTMLSpanElement | null>(null);
  /* `true` au premier rendu : le HTML part déjà visible (voir règle 2), et l'observateur ne fait que
     rejouer l'animation quand le panneau entre à l'écran. */
  const [vu, setVu] = useState(true);

  useEffect(() => {
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduit || !ref.current) return;
    setVu(false);
    const cible = ref.current;
    const observateur = new IntersectionObserver(
      (entrees) => {
        for (const entree of entrees) {
          if (entree.isIntersecting) {
            window.setTimeout(() => setVu(true), delai);
            observateur.disconnect();
          }
        }
      },
      { rootMargin: "-40px 0px", threshold: 0.25 },
    );
    observateur.observe(cible);
    return () => observateur.disconnect();
  }, [delai]);

  return (
    <span
      className="zrb-panneau"
      ref={ref}
      data-vu={vu ? "oui" : "non"}
      style={{ "--zrb-part": `${Math.max(0, Math.min(100, part))}%` } as CSSProperties}
    >
      <span className="zrb-grille" aria-hidden="true" />
      <span className="zrb-haut">
        <span className="zrb-statut">{statut}</span>
        <span className="zrb-ligne" aria-hidden="true">
          <i />
        </span>
        <span className="zrb-part">{partLabel}</span>
      </span>

      <span className="zrb-robot" aria-hidden="true">
        <img src={image} alt="" width={1000} height={545} loading="lazy" decoding="async" />
        <span className="zrb-arc" />
        <span className="zrb-arc zrb-arc-b" />
      </span>

      <span className="zrb-mot">
        <b>{mot}</b>
        {motBis ? <em>{motBis}</em> : null}
      </span>
      <span className="zrb-coin">{coin}</span>
      <span className="zrb-fleche" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18">
          <path d="M12 4v12l-5-5-1.4 1.4L12 19l6.4-6.6L17 11l-5 5V4z" fill="currentColor" />
        </svg>
      </span>
    </span>
  );
}
