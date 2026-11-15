import type { IconName } from "@/app-shell/icons";
import type { ServiceId } from "./catalog";

/* Une icône par offre, et un chemin de trois tuiles par offre.
 *
 * Les deux tables sont exhaustives sur ServiceId : ajouter une offre sans lui dessiner son chemin ne
 * compile pas. Les icônes sont celles de src/app-shell/icons — même trait, même 24×24, aucun paquet
 * importé, aucun logo de client.
 *
 * Le chemin répond à la seule question qu'une carte de prix laisse ouverte : « d'où ça part, et
 * qu'est-ce qui arrive chez moi ? »
 */

export const SERVICE_ICON: Record<ServiceId, IconName> = {
  audit: "shield",
  content: "sparkles",
  site: "site",
  "site-content": "box",
  app: "chip",
  video: "film",
  identity: "card",
  training: "class",
  campaign: "mail",
};

export const SERVICE_PATH: Record<ServiceId, [IconName, IconName, IconName]> = {
  audit: ["globe", "shield", "seo"],
  content: ["sparkles", "agent", "text"],
  site: ["file", "code", "site"],
  "site-content": ["box", "site", "text"],
  app: ["path", "code", "chip"],
  video: ["footage", "montage", "film"],
  identity: ["text", "image", "card"],
  training: ["user", "class", "file"],
  campaign: ["mail", "send", "radar"],
};
