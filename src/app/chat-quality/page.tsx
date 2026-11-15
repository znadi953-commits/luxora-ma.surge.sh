import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { currentUser, isAdmin } from "@/auth/current";
import { QualityClient } from "@/quality-ui/quality-client";

import "@/app-shell/shell.css";
import "@/quality-ui/quality.css";

/* /chat-quality — le tableau « le chat s'améliore avec le temps » du
   propriétaire : examens rejoués (scores datés, comparables) + journal des
   corrections (Critic + visiteurs), matière des fiches de révision.
   Admin uniquement, noindex — même verrou que /cyber. */

export const metadata: Metadata = {
  title: "Chat — amélioration continue (propriétaire)",
  description: "Examens rejoués du chat, scores datés et journal de qualité : la boucle d'amélioration du propriétaire.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ChatQualityPage() {
  const user = await currentUser().catch(() => null);
  const owner = isAdmin(user);
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current={owner ? "security" : "home"} />
      {owner ? (
        <QualityClient />
      ) : (
        <main className="cq-lock">
          <h1>🔒 Amélioration du chat — propriétaire uniquement</h1>
          <p>
            Cette page montre comment le chat s'améliore avec le temps : ses examens rejoués, leurs scores
            datés, et le journal des corrections (module Critic + visiteurs) qui nourrit les fiches de
            révision. Elle est réservée au compte administrateur du studio.
          </p>
          <a href="/login?next=/chat-quality">Se connecter avec le compte propriétaire</a>
        </main>
      )}
    </div>
  );
}
