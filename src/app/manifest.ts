import type { MetadataRoute } from "next";

import { STUDIO_BG } from "@/site";

export default function manifest(): MetadataRoute.Manifest & { display_override?: string[] } {
  return {
    name: "ChatAgent",
    /* Application unique sur PC, Mac, Linux, Android, iOS et Montre Connectée : nommée strictement ChatAgent */
    short_name: "ChatAgent",
    description:
      "ChatAgent — L'application tout-en-un qui construit vos agents IA, les entraîne sur les données de chaque entreprise et les connecte à toutes les plateformes et tous les appareils.",
    lang: "fr-MA",
    id: "/chat",
    start_url: "/chat",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    background_color: STUDIO_BG,
    theme_color: STUDIO_BG,
    categories: ["productivity", "business", "utilities"],
    shortcuts: [
      { name: "ChatAgent", short_name: "ChatAgent", url: "/chat" },
      { name: "Usine d'Agents & Data", short_name: "Agents", url: "/chat?hub=1" },
      { name: "Mode Montre (Watch)", short_name: "Watch", url: "/chat?watch=1" },
    ],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
