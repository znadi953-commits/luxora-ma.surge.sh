import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { VerifyClient } from "@/verify-ui/verify-client";

import "@/verify-ui/verify.css";

/* /verify — a public page on purpose: the thing people want to check is often private, and asking
   for an account before letting someone test a suspicious file is asking them to upload it to a
   stranger. Nothing is uploaded here at all — the analysis runs in the visitor's browser — so the
   page carries no cost, no quota, and no key. */

export const metadata: Metadata = {
  title: "Vérifier un visage, une voix — le trucage mesuré dans votre navigateur",
  description:
    "Photo, vidéo ou message vocal : la recompression locale, le grain, la grille JPEG, le spectre de la voix, les silences et la respiration, mesurés ici, sans envoi. Un rapport chiffré avec ce que chaque mesure vaut et quand elle ment.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/verify" },
};

export default function VerifyPage() {
  return (
    <div className="zn">
      <AppNav current="verify" />
      <VerifyClient />
    </div>
  );
}
