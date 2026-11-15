import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { HubPage } from "@/app-shell/hub-page";
import { getPricing } from "@/db/settings";
import { FilmsClient } from "@/films-ui/films-client";
import { MediaClient } from "@/media-ui/media-client";
import { MontageClient } from "@/montage-ui/montage-client";
import { AnimateLab } from "@/motion-lab/animate-lab";
import { MotionTabs } from "@/motion-ui/motion-tabs";
import { StockClient } from "@/stock-ui/stock-client";

import "@/app-shell/shell.css";
import "@/app-shell/hub-page.css";
import "@/router-ui/router-ui.css";
import "@/montage-ui/montage.css";
import "@/films-ui/films.css";
import "@/insta-ui/insta.css";
import "@/motion-ui/motion.css";
import "@/stock-ui/stock.css";
import "@/media-ui/media.css";
import "@/motion-lab/animate.css";

/* /montage — the whole video room on one page.
 *
 * Six tools used to live at six addresses: the editor here, the 157 film looks at /films, the
 * animated text at /motion, the free footage at /stock, the free pictures at /media, the camera
 * moves at /animate. Someone who wanted "a video" had to guess which door. Now there is one page,
 * six sections, a strip of anchors at the top and a link that lands on the section
 * (`/montage#films`). The old addresses redirect here, each to its own section.
 *
 * The tools are the same components, unchanged, mounted in the shell each one was written for —
 * nothing was bent to fit, which is why the export still renders exactly what it rendered before.
 */

export const metadata: Metadata = {
  title: "Vidéo — éditeur, styles de film, texte animé, images libres",
  description:
    "Une page pour toute la vidéo : le montage dans le navigateur, 157 styles de film, le texte animé, du b-roll libre, des images libres et dix-huit mouvements de caméra.",
  robots: { index: false, follow: false },
};

export default async function MontagePage() {
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="montage" />
      <HubPage
        kicker="la vidéo · une page"
        title="Toute la vidéo, au même endroit."
        lead="Le montage, les styles de film, le texte animé, les images libres et les mouvements de caméra tenaient sur six pages ; ils tiennent maintenant sur une. L'éditeur exporte un vrai MP4 sur votre appareil ; les autres sections l'habillent."
        sections={[
          {
            id: "editeur",
            label: "Éditeur",
            title: "Monter, couper, sous-titrer, exporter",
            lead: "Des clips bout à bout, un découpage, des mots par-dessus, une voix ou une musique, des sous-titres — et un seul MP4, rendu par FFmpeg dans cet onglet. Rien n'est envoyé.",
            shell: "rt",
            body: <MontageClient />,
            note: "En bas de cette section, la suite de tests vérifie la coupe, les sous-titres et le son avant que vous exportiez.",
          },
          {
            id: "films",
            label: "Styles de film",
            title: "157 styles de film, dessinés en code",
            lead: "Chaque style est un jeu de courbes, de grain et de couleurs — pas un filtre acheté. Choisissez-en un, lisez ce qu'il fait, appliquez-le à votre tournage.",
            body: <FilmsClient siteCost={pricing.costs.site} />,
          },
          {
            id: "motion",
            label: "Texte animé",
            title: "Du texte qui bouge, exporté en vidéo",
            lead: "Titres, citations, extraits de code : une animation rendue image par image dans le navigateur, prête à tomber dans le montage.",
            shell: "rt",
            body: <MotionTabs />,
          },
          {
            id: "stock",
            label: "Plans libres",
            title: "Du b-roll libre, avec ses preuves",
            lead: "Internet Archive, Wikimedia et la NASA, interrogés en direct : le format, la taille, la date et la licence de chaque plan, avant de le télécharger.",
            body: <StockClient />,
          },
          {
            id: "banque",
            label: "Banque d'images",
            title: "Des images libres, expliquées",
            lead: "Une sélection de banques open source, avec ce que chacune accepte vraiment et ce qu'elle interdit.",
            body: <MediaClient />,
          },
          {
            id: "camera",
            label: "Mouvements",
            title: "Dix-huit mouvements de caméra",
            lead: "Un plan fixe qui respire : chaque mouvement est décrit, prêt à copier dans votre générateur, et les cinq principaux sont rendus par le moteur du studio.",
            body: <AnimateLab />,
          },
        ]}
        offer={{
          line: "Ces outils sont gratuits et tournent chez vous. L'offre Vidéo, c'est le tournage écrit avant : quels plans, dans quel ordre, quels sous-titres, et l'export livré.",
          href: "/services#video",
          label: "Voir l'offre vidéo",
        }}
      />
    </div>
  );
}
