import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { shellFont } from "@/app-shell/font";
import { PersonaClient } from "@/persona/persona-client";

/* /persona-clone — Clone Persona (SITIN.AI) : un clone digital qui parle avec
   le style de la personne, donne de la valeur, qualifie les leads en 2
   questions max et envoie les leads chauds vers WhatsApp/Calendly. Honnête
   sur son identité quand on le lui demande ; config dans le navigateur. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Clone Persona — votre clone digital qui qualifie les leads",
  description:
    "Configurez votre clone digital (style, services, lien) : il répond comme vous en Moroccan Mix, qualifie les leads (objectif, budget) et transfère les leads chauds vers WhatsApp/Calendly.",
  robots: { index: false, follow: false },
};

export default function PersonaClonePage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#ffffff", minHeight: "100dvh" }}>
      <PersonaClient />
    </div>
  );
}
