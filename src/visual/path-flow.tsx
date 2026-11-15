import { Icons, type IconName } from "@/app-shell/icons";

import "./path-flow.css";

/* Un chemin, en trois tuiles — le même dessin que le canvas d'/automatisation, réduit à ce qu'une
 * carte peut porter : d'où ça part, ce qui se passe au milieu, ce qui arrive dans vos mains.
 *
 * Il n'y a aucun JavaScript ici : trois tuiles, deux fils, et une animation CSS de tirets qui
 * n'existe que pour dire « ceci coule dans ce sens ». Un lecteur avec JS coupé, ou un crawler, reçoit
 * le chemin entier — c'est le chemin qui vend, pas l'animation.
 */

export type PathStep = { icon: IconName; label: string };

export function PathFlow({
  steps,
  label,
  inline = false,
}: {
  steps: PathStep[];
  label?: string;
  /** inside a <button> an <ol> is invalid HTML, so the card variant is a span chain */
  inline?: boolean;
}) {
  const Tag = inline ? "span" : "ol";
  const Step = inline ? "span" : "li";
  return (
    <Tag className="zp" style={{ ["--zp-n" as string]: steps.length }} aria-label={label}>
      {steps.map((step, index) => {
        const Mark = Icons[step.icon];
        return (
          <Step className="zp-step" key={`${step.icon}-${index}`}>
            <span className="zp-tile" aria-hidden>
              <Mark />
            </span>
            <span className="zp-label">{step.label}</span>
            {index < steps.length - 1 ? <span className="zp-wire" aria-hidden /> : null}
          </Step>
        );
      })}
    </Tag>
  );
}
