import type { PublicUser } from "@/auth/users";

export function CyberLock({ me }: { me: PublicUser | null }) {
  return (
    <main className="cy-lock">
      <div className="cy-lock-card">
        <div className="cy-lock-icon" aria-hidden="true">🔒</div>
        <h1>CYBERSECURITY — accès propriétaire</h1>
        <p>
          Cet outil réunit les 8 agents sécurité du studio (opérations, offensif autorisé, défensif, cloud,
          application, GRC, forensique, architecture). Il n'examine que les actifs du propriétaire et il est
          réservé à son compte administrateur — aucun client ne peut le voir ni le lancer.
        </p>
        <p className="cy-lock-me">
          {me ? `Vous êtes connecté comme ${me.email} — ce compte n'est pas le propriétaire.` : "Vous n'êtes pas connecté."}
        </p>
        <a className="cy-lock-btn" href="/login?next=/cyber">Se connecter avec le compte propriétaire</a>
      </div>
    </main>
  );
}
