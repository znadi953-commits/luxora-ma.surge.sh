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
  title: "RAG-Anything & LightRAG — Recherche Multimodale, Tableaux, LaTeX, Images VLM & Graphe",
  description:
    "Studio RAG-Anything natif : ingestion PDF, Word, Excel, PowerPoint, LaTeX et Images VLM, graphe de connaissances cross-modal LightRAG, triple fusion RRF (BM25 + Vecteur 768d + Graphe) et banc d'essai.",
  robots: { index: true, follow: true },
};

export default function RagPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="rag" />
      <RagClient />
    </div>
  );
}
