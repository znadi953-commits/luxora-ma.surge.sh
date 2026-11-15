import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { CampaignClient } from "@/campaign-ui/campaign-client";

import "@/app-shell/shell.css";
import "@/campaign-ui/campaign.css";

/* /campaign — one message to a hundred addresses, with the client's own provider key.
   The page is the careful path: compose, check the list, see the rendered messages, send one to
   yourself, then the batch. Nothing is stored anywhere: the key and the list live in this tab. */

export const metadata: Metadata = {
  title: "Campagne — un message, cent adresses",
  description:
    "Écrivez un message, collez la liste, voyez le rendu des trois premiers destinataires et la requête exacte, puis envoyez avec votre clé Resend ou Brevo — les adresses refusées et les doublons sont montrés avant, jamais après.",
  robots: { index: false, follow: false },
};

export default function CampaignPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="campaign" />
      <CampaignClient />
    </div>
  );
}
