import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { Product3dClient } from "@/product3d-ui/product3d-client";

import "@/app-shell/shell.css";
import "@/product3d-ui/product3d.css";

export const metadata: Metadata = {
  title: "Product 3D — page produit éclatée, Play Reels et DM de vente",
  description: "Un produit 3D qui tourne, s'éclate en pièces étiquetées, se filme en Play 25 s au cadre 1080×1920, avec specs saisies et DM de vente généré.",
  robots: { index: false, follow: false },
};

export default function Product3dPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="product-3d" />
      <Product3dClient />
    </div>
  );
}
