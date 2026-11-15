import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { FlowClient } from "@/flow-ui/flow-client";

import "@/app-shell/shell.css";
import "@/router-ui/router-ui.css";
import "@/flow-ui/flow.css";
import "@/flow-ui/flow-canvas.css";
import "./workflows.css";

/* /flow — Workflows, in the studio.
 *
 * The board was built as a page of its own: its own bar, its own fonts, no way in from the site.
 * Now it wears the studio's bar and the studio's margin, and it is where the four networks are:
 * a Telegram node, an X node, a Facebook page node, an Instagram node — each with the mark a client
 * knows, each with the id and the key it needs, and none of them pretending to send anything
 * without one.
 */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Workflows — enchaîner les étapes, et publier sur Telegram, X, Facebook ou Instagram",
  description:
    "Un tableau de nœuds comme n8n : entrées, IA du routeur gratuit, web, documents, code, condition, image, et les quatre réseaux. Les nœuds sociaux composent la requête exacte, et publient vraiment quand vous donnez la clé.",
  alternates: { canonical: "/flow" },
  robots: { index: true, follow: true },
};

export default function FlowPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="flow" />
      <div className={`wf-head fl-intro`}>
        <p className="wf-kicker">workflows · des nœuds, pas des promesses</p>
        <h1>Un tableau, des étapes, et les réseaux au bout.</h1>
        <p className="wf-lead">
          Enchaînez une entrée, l&apos;IA du routeur gratuit, le web, vos documents, du code, une condition, une
          image — puis Telegram, X, Facebook ou Instagram. Pressez Exécuter et lisez les logs : chaque ligne est
          la réponse réelle de l&apos;étape, et un nœud social sans clé écrit la requête qu&apos;il aurait envoyée
          au lieu de faire semblant.
        </p>
      </div>
      <div className={`wf-board rt ${inter.variable}`}>
        <FlowClient />
      </div>
    </div>
  );
}
