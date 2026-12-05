import type { Metadata } from "next";

import { MemoryClient } from "./memory-client";

import "./memory.css";

export const metadata: Metadata = {
  title: "Mémoires — Zin",
  description: "La couche mémoire partagée : un contexte pour toutes vos conversations et tous les modèles du router.",
  robots: { index: false, follow: false },
};

export default function MemoryPage() {
  return <MemoryClient />;
}
