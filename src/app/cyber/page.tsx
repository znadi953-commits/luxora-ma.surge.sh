import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { currentUser, isAdmin } from "@/auth/current";
import { publicUser } from "@/auth/users";
import { CyberClient } from "@/cyber-ui/cyber-client";
import { CyberLock } from "@/cyber-ui/cyber-lock";

import "@/app-shell/shell.css";
import "@/cyber-ui/cyber.css";

/* /cyber — l'agent CYBERSECURITY du propriétaire (8 spécialistes, carte
   « Cybersecurity Career Map »). La page elle-même est le verrou : seul le
   compte admin voit l'outil ; tout autre visiteur voit l'écran fermé, et
   l'API refuse de toute façon tout non-admin. Jamais référencée : noindex. */

export const metadata: Metadata = {
  title: "Cybersecurity — propriétaire",
  description: "Les 8 agents sécurité du propriétaire : opérations, offensif autorisé, défensif, cloud, application, GRC, forensique, architecture — sur ses seuls actifs déclarés.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CyberPage() {
  const user = await currentUser().catch(() => null);
  const owner = isAdmin(user);
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current={owner ? "security" : "home"} />
      {owner ? <CyberClient /> : <CyberLock me={user ? publicUser(user) : null} />}
    </div>
  );
}
