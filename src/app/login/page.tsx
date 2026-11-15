import type { Metadata } from "next";

import { AuthForm } from "@/app-shell/auth-form";
import { shellFont } from "@/app-shell/font";
import { SignedInBounce } from "@/app-shell/signed-in-bounce";
import { getPricing } from "@/db/settings";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "Sign in — Zin",
  description:
    "Sign in to Zin: an AI team that writes, draws, films, edits and finds clients in one place. Free tokens at sign-up, French, English and Arabic.",
  robots: { index: false, follow: true },
};

/* La page de connexion est la même pour tout le monde (le formulaire ne dépend d'aucun compte) :
 * elle est donc rendue une fois et servie depuis le cache. Avant, elle interrogeait la base à chaque
 * visite pour savoir si le visiteur était déjà connecté, ce qui coûtait un aller-retour avant le
 * premier octet — et un audit extérieur l'a mesuré à 1,1 s. Les prix viennent toujours de la base,
 * rafraîchis toutes les cinq minutes.
 *
 * `revalidate` reste volontairement court : le bonus de bienvenue affiché dans le formulaire est un
 * vrai chiffre du catalogue, pas un chiffre tapé dans la page. */
export const revalidate = 300;

export default async function LoginPage() {
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <SignedInBounce />
      <AuthForm mode="login" pricing={pricing} />
      {/* Ce que voit un robot ou un navigateur sans JavaScript : le formulaire ne peut pas
          fonctionner, mais la page dit où aller et ce qu'elle contient. */}
      <noscript>
        <div className="zn-auth-noscript">
          <p>
            The sign-in form needs JavaScript. If you cannot use it: create a free account on <a href="/signup">the sign-up page</a>, read{" "}
            <a href="/services">what the studio does</a>, or ask for a password reset on <a href="/support">the support page</a> — no e-mail is
            needed for that.
          </p>
        </div>
      </noscript>
    </div>
  );
}
