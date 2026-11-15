import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { HubPage } from "@/app-shell/hub-page";
import { CodeClient } from "@/code-ui/code-client";
import { CommandBookClient } from "@/commands-ui/commandbook-client";
import { TerminalClient } from "@/terminal-ui/terminal-client";

import "@/app-shell/shell.css";
import "@/app-shell/hub-page.css";
import "@/terminal-ui/terminal.css";
import "@/commands-ui/commandbook.css";

/* /terminal — one line, and the two pages that were its manuals.
 *
 * The terminal answers in one line: a quote with TVA, an audit with a grade, a path with hours, a
 * question. It used to sit beside /code (the console that writes every step out) and /commands (the
 * shell's cheat sheet) as if they were different products. They are one intention — type something,
 * get real work out — so they are three sections of one page now, and the old addresses redirect.
 */

export const metadata: Metadata = {
  title: "Terminal — une ligne pour tout, les commandes, la console",
  description:
    "Tapez une ligne : un devis avec TVA, un audit noté, un parcours, une question. Avec le livre des commandes du shell et la console qui écrit chaque étape.",
  robots: { index: false, follow: false },
};

export default function TerminalPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="terminal" />
      <HubPage
        kicker="taper · une ligne"
        title="Une ligne, et le travail est fait."
        lead="Le terminal comprend une phrase et rend un résultat vérifiable — un prix, une note, un parcours. Les deux pages qui l'entouraient sont ici : les commandes du shell et la console qui écrit chaque étape."
        sections={[
          {
            id: "ligne",
            label: "Terminal",
            title: "Une ligne pour tout",
            lead: "« devis site 5 pages » sort un devis avec la TVA. « audit exemple.ma » note le site. « apprends-moi docker » rend un parcours avec les heures. La même ligne, quatre métiers.",
            body: <TerminalClient />,
            note: "Les commandes gratuites marchent sans compte ; celles qui touchent un dossier demandent la session.",
          },
          {
            id: "commandes",
            label: "Commandes",
            title: "Le shell, avec le piège de chaque commande",
            lead: "Les commandes qu'on oublie et celles qu'on croit connaître : ce qu'elles font, et ce qui arrive quand on se trompe d'un caractère.",
            body: <CommandBookClient />,
          },
          {
            id: "console",
            label: "Console",
            title: "La console qui écrit chaque étape",
            lead: "Un besoin en français, et le plan s'écrit ligne par ligne — ce qui est fait, ce qui reste, et ce qui a échoué.",
            body: <CodeClient name="console" />,
          },
        ]}
        offer={{
          line: "Tout le studio tient dans une ligne ici. L'offre Outil sur mesure met cette ligne dans votre équipe : un tableau de bord, une API, un outil interne.",
          href: "/services#app",
          label: "Voir l'offre outil",
        }}
      />
    </div>
  );
}
