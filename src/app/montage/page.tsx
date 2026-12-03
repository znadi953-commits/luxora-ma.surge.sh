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
            /* Studio Montage IA (2026-12-01, demande du propriétaire : « Blast montage
               bhal CapCut, ga3 les options, liés avec ga3 les vidéos du site et les
               agents du montage/script/contenu commerce — les agents s'occupent de
               tout »). La barre d'outils ci-dessous route vers les vraies sections de
               la page ; les agents préparent (script, plan, textes) dans le chat,
               l'éditeur d'en dessous exécute et exporte le MP4 — rien de décoratif. */
            id: "studio-ia",
            label: "Studio IA",
            title: "Le studio de montage IA — les agents montent avec vous",
            lead: "Comme dans votre éditeur préféré : un écran, une timeline, toutes les options. La différence : les agents du studio écrivent le script, choisissent les moments, préparent les sous-titres — vous validez, l'éditeur exporte un vrai MP4.",
            body: (
              <div>
                <div style={{ background: "#0a0a0c", border: "1px solid #26262c", borderRadius: 18, padding: 16, color: "#f2f2f5" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <span style={{ fontSize: 13, opacity: 0.75 }}>🎬 Mon projet — commerce</span>
                    <span>
                      <span style={{ background: "#1d1d22", borderRadius: 8, padding: "6px 10px", fontSize: 12, marginInlineEnd: 8 }}>AI UHD ▾</span>
                      <a href="#editeur" style={{ background: "#2ea6ff", color: "#fff", borderRadius: 8, padding: "6px 14px", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>Export</a>
                    </span>
                  </div>
                  <div style={{ background: "linear-gradient(160deg,#fdfdfd,#dfe7ee)", borderRadius: 12, height: 170, display: "flex", alignItems: "center", justifyContent: "center", color: "#33414f", fontSize: 15 }}>
                    ▶ Aperçu vidéo 9:16 / 16:9 — vos clips apparaissent ici
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 12 }} aria-label="Timeline">
                    <span style={{ flex: 3, background: "#39424e", borderRadius: 6, padding: "8px 10px", fontSize: 12 }}>🎞️ Clip 1 · accroche</span>
                    <span style={{ flex: 2, background: "#2ea6ff", borderRadius: 6, padding: "8px 10px", fontSize: 12 }}>🎞️ Clip 2 · produit</span>
                    <span style={{ flex: 2, background: "#39424e", borderRadius: 6, padding: "8px 10px", fontSize: 12 }}>🎵 Audio</span>
                    <span style={{ flex: 1, background: "#39424e", borderRadius: 6, padding: "8px 10px", fontSize: 12 }}>T Texte</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                    {[
                      ["🖼️ Cover", "#editeur"], ["✂️ Split", "#editeur"], ["🎞️ Animations", "#motion"],
                      ["✨ Effects", "#films"], ["🤖 AI image", "#banque"], ["🎥 AI video", "#camera"],
                      ["🎵 Add audio", "#editeur"], ["T Add text", "#motion"], ["🗑️ Delete", "#editeur"],
                    ].map(([label, href]) => (
                      <a key={label} href={href} style={{ background: "#1d1d22", color: "#f2f2f5", borderRadius: 10, padding: "9px 13px", fontSize: 13, textDecoration: "none" }}>{label}</a>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: 22, border: "1px solid #2ea6ff", borderRadius: 16, padding: 18, background: "rgba(46,166,255,.07)" }}>
                  <h3 style={{ margin: "0 0 6px" }}>🎬 L'Agent Réalisateur — un seul ordre, une vidéo prête</h3>
                  <p style={{ opacity: 0.85, lineHeight: 1.7, margin: "0 0 12px" }}>
                    Vous lui dites ce que vous voulez — un reel, un clip, une vidéo produit, n'importe quel contenu —
                    et <strong>il prend le relais</strong> : il répartit le travail entre les agents (script, design de couverture,
                    voix, montage, publication), les supervise, et vous remet le pack complet. Vous ne briefiez personne d'autre.
                    Donnez-lui un <strong>lien de reel que vous aimez</strong> : il l'étudie (accroche, rythme, captions, musique),
                    en prend les techniques — sans copier le contenu — et les applique à votre vidéo, avec une musique adaptée à chaque scène.
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 14 }}>
                    <span style={{ background: "#1d1d22", borderRadius: 999, padding: "7px 12px" }}>1 · Vous décrivez la vidéo</span><span>→</span>
                    <span style={{ background: "#1d1d22", borderRadius: 999, padding: "7px 12px" }}>2 · Il répartit : ✍️ script · 🎨 cover · 🎙️ voix · 🎬 montage</span><span>→</span>
                    <span style={{ background: "#1d1d22", borderRadius: 999, padding: "7px 12px" }}>3 · Les agents produisent</span><span>→</span>
                    <span style={{ background: "#2ea6ff", color: "#fff", borderRadius: 999, padding: "7px 12px", fontWeight: 700 }}>4 · Vidéo prête (MP4) + pack publication</span>
                  </div>
                  <p style={{ margin: "14px 0 0" }}>
                    <a href="/chat" style={{ background: "#2ea6ff", color: "#fff", borderRadius: 10, padding: "10px 16px", fontWeight: 700, textDecoration: "none" }}>🎬 Donner un ordre au Réalisateur</a>
                    <span style={{ opacity: 0.7, fontSize: 13, marginInlineStart: 10 }}>Ex. : « un reel de 20 s pour mon café » — il s'occupe du reste.</span>
                  </p>
                </div>

                <h3 style={{ margin: "26px 0 6px" }}>Les agents qui s'occupent du montage — من السكريبت حتى التصدير</h3>
                <p style={{ opacity: 0.8, lineHeight: 1.7, margin: "0 0 14px" }}>
                  Même technique que les grands studios : les agents préparent et décident, les outils exécutent.
                  Vous donnez le sujet ou la vidéo longue, ils reviennent avec le plan prêt à monter.
                </p>
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))" }}>
                  {[
                    ["✍️", "Agent Script & Contenu commerce", "Accroches, scripts mot à mot, captions, feuilles de tournage — le contenu qui vend, en darija ou en français.", "/chat", "Lui donner un sujet"],
                    ["🎬", "Agent Montage", "Choisit les 3 meilleurs moments, l'ordre des plans, les coupes et les sous-titres — puis l'éditeur ci-dessous monte et exporte le MP4.", "#editeur", "Ouvrir l'éditeur"],
                    ["🎞️", "Styles & Plans libres", "157 styles de film du studio + du b-roll libre vérifié (licences affichées) pour habiller vos montages.", "#films", "Voir les styles"],
                    ["🔎", "Chercheur Vidéo", "Aucun script factuel de mémoire : dossier de matière sourcé avant d'écrire, angles déjà pris et angle libre.", "/chat", "Préparer un sujet"],
                    ["🎛️", "Producteur Vidéo", "Choisit les outils (notés sur 7 critères), estime le budget avant, plafond de dépense avec votre accord.", "/chat", "Estimer un projet"],
                    ["🎞️", "Reviewer Vidéo", "Le contrôle qualité final : vraie vidéo ou diaporama déguisé, captions, audio, durée, vérité des faits.", "/chat", "Contrôler une vidéo"],
                    ["🛍️", "Contenu du mois (service)", "30 pièces prêtes à publier pour votre commerce : angles, scripts, couvertures, légendes et heures de publication.", "/services#content", "Voir le service"],
                  ].map(([icon, name, desc, href, cta]) => (
                    <article key={name} style={{ border: "1px solid #26262c", borderRadius: 14, padding: 16 }}>
                      <p style={{ fontSize: 22, margin: "0 0 6px" }}>{icon}</p>
                      <h4 style={{ margin: "0 0 6px" }}>{name}</h4>
                      <p style={{ opacity: 0.8, lineHeight: 1.65, margin: "0 0 12px", fontSize: 14 }}>{desc}</p>
                      <a href={href} style={{ fontWeight: 700 }}>{cta} →</a>
                    </article>
                  ))}
                </div>
                <p style={{ opacity: 0.65, fontSize: 13, lineHeight: 1.7, marginTop: 14 }}>
                  Honnête, comme toujours : l'agent écrit et planifie dans le chat, le montage se rend dans l'éditeur
                  du navigateur (FFmpeg, chez vous, rien n'est envoyé) — et la vidéo par code se fabrique aussi dans le chat.
                </p>
              </div>
            ),
          },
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
