import type { MetadataRoute } from "next";

import { SITE_DESCRIPTION, STUDIO_BG } from "@/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Luxora Studio — Zin",
    /* le nom de l'app installée : le nom du produit, pas la phrase du titre */
    short_name: "Luxora",
    description: SITE_DESCRIPTION,
    lang: "fr-MA",
    id: "/chat",
    start_url: "/chat",
    scope: "/",
    display: "standalone",
    /* Installed, the app opens on the dashboard; both colors are the app's ground. */
    background_color: STUDIO_BG,
    theme_color: STUDIO_BG,
    categories: ["productivity", "business", "graphics"],
    shortcuts: [
      { name: "Chat", short_name: "Chat", url: "/chat" },
      { name: "Qualité du chat", short_name: "Qualité", url: "/chat-quality" },
      { name: "APIs", short_name: "APIs", url: "/apis" },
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
