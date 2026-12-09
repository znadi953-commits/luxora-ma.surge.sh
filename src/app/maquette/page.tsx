import type { Metadata } from "next";

import MaquetteClient from "./maquette-client";
import "./maquette.css";

export const metadata: Metadata = {
  title: "Maquette — Casablanca (hybride Blender GLB + three.js) | Luxora Studio",
  description:
    "Maquette web interactive d'un bloc de Casablanca : GLB exporté depuis Blender si présent, sinon placeholder procédural (étiqueté DÉMONSTRATION). Contrôles Street / Station / Top view / Bloc entier, Day/Night, Auto tour 30 s.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

export default function MaquettePage() {
  return <MaquetteClient />;
}
