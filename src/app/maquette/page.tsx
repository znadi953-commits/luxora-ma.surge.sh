import type { Metadata } from "next";

import MaquetteClient from "./maquette-client";
import "./maquette.css";

export const metadata: Metadata = {
  title: "Casablanca Open-World — Luxora × OpenGeoWorld (MIT) | Luxora Studio",
  description:
    "La vraie Casablanca en 3D (OpenGeoWorld, MIT, Esri/OSM) dans un habillage jeu : « ابنّي كازا » (pick → build auto), mode marche, presets Street/Anfa · Casa-Port · Top · Bloc, جولة 30s, mission HUD « وصّل قهوى ».",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

export default function MaquettePage() {
  return <MaquetteClient />;
}
