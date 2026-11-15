import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { RagClient } from "@/rag-ui/rag-client";

import "@/app-shell/shell.css";
import "@/rag-ui/rag.css";

/* /rag — the retrieval layer, visible. Layer 2 of the architecture poster, built instead of described:
   chunking, a real index, a keyword ranking, a vector ranking, their fusion and a reranker, each one
   printed with its scores. No model is called on this page, so nothing here can be a claim. */

export const metadata: Metadata = {
  title: "Retrieval — les quatre étages de la recherche",
  description:
    "Mots-clés, vecteur, fusion RRF et rerank : les quatre classements d'une recherche hybride, calculés ici, avec leurs scores, leurs sources et le banc d'essai qui mesure chaque étage.",
  robots: { index: false, follow: false },
};

export default function RagPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="rag" />
      <RagClient />
    </div>
  );
}
