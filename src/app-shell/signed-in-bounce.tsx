"use client";

import { useEffect } from "react";

/* Un compte déjà connecté qui retape /login n'a rien à faire devant un formulaire vide.
 *
 * Cette redirection se faisait sur le serveur (`currentUser()` dans la page) — et c'est ce qui
 * rendait la page **impossible à mettre en cache** : chaque visite coûtait un aller-retour vers la
 * base avant le premier octet. Un audit extérieur l'a mesuré à 1,1 s. La page est maintenant servie
 * depuis le cache, et le seul cas qui a besoin d'une vérification — « suis-je déjà entré ? » — se
 * règle ici, après l'affichage. Si le cookie est périmé, `/api/auth/me` répond 401 et il ne se passe
 * rien : pas de boucle /login → /home → /login, contrairement à une redirection posée sur la seule
 * présence du cookie.
 */
export function SignedInBounce() {
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((answer) => (answer.ok ? answer.json() : null))
      .then((data: { user?: { id?: string } } | null) => {
        if (!alive || !data?.user) return;
        const next = new URLSearchParams(window.location.search).get("next") ?? "";
        const safe = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") && !next.startsWith("/signup") ? next : "/home";
        window.location.replace(safe);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return null;
}
