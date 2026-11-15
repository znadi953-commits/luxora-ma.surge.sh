import type { Metadata } from "next";

import { AuthForm } from "@/app-shell/auth-form";
import { shellFont } from "@/app-shell/font";
import { SignedInBounce } from "@/app-shell/signed-in-bounce";
import { getPricing } from "@/db/settings";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "Create your free account — Zin",
  description:
    "Join Zin free: tokens to try the AI agent, the chat that sees pictures, the website builder and the image, video and voice studios. French, English and Arabic.",
  alternates: { canonical: "/signup" },
};

/* Même raison que /login : la page ne dépend d'aucun compte (le bonus vient du catalogue, rafraîchi
 * toutes les cinq minutes), donc elle est rendue une fois puis servie depuis le cache. */
export const revalidate = 300;

export default async function SignupPage() {
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <SignedInBounce />
      <AuthForm mode="signup" pricing={pricing} />
      <noscript>
        <div className="zn-auth-noscript">
          <p>
            The sign-up form needs JavaScript. Meanwhile: read <a href="/services">what the studio does</a>, see{" "}
            <a href="/echelle">where it stops</a>, or check <a href="/support">the support page</a> for a password reset and common questions.
          </p>
        </div>
      </noscript>
    </div>
  );
}
