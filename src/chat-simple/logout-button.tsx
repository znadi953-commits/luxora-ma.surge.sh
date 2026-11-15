"use client";

import { useState } from "react";

import { useSession } from "@/app-shell/session-store";

/* Bouton Déconnexion — toujours visible en haut à droite du chat quand un
   compte est connecté. Un clic : POST /api/auth/logout (le serveur efface le
   cookie de session), puis retour à la page de login. Sans lui, un client
   déjà connecté ne revoyait jamais l'écran de connexion. */

export function LogoutButton() {
  const { me } = useSession();
  const [busy, setBusy] = useState(false);

  if (!me) return null;

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      /* le cookie est effacé côté serveur quand l'appel passe ; sinon la
         redirection vers /login?next=/chat reste le chemin le plus sûr */
    }
    window.location.href = "/login?next=/chat";
  }

  return (
    <button type="button" className="zlo-out" onClick={() => void logout()} disabled={busy} title={me.email}>
      ⏻ {busy ? "Déconnexion…" : "Se déconnecter"}
    </button>
  );
}
