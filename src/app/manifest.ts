import type { MetadataRoute } from "next";

import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, STUDIO_BG } from "@/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_TITLE,
    /* le nom de l'app installée : le nom du produit, pas la phrase du titre */
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: "/home",
    scope: "/",
    display: "standalone",
    /* Installed, the app opens on the dashboard; both colors are the app's ground. */
    background_color: STUDIO_BG,
    theme_color: STUDIO_BG,
    categories: ["productivity", "business", "graphics"],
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
