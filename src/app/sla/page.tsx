import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SLA & fiabilité — Luxora Studio",
  description: "Engagements de fiabilité Luxora Studio : disponibilité cible, temps de réponse, validation humaine, limites déclarées.",
};

const rows: [string, string][] = [
  ["Disponibilité cible", "99,5 % mensuelle sur l'interface chat (hébergement Vercel) — cible, mesurée par /api/health, pas encore un historique public."],
  ["Temps de première réponse chat", "Cible < 10 s en streaming sur les questions texte (mesuré 6–10 s aux examens de production)."],
  ["Validation humaine", "Toute action externe (paiement, envoi, suppression, ordre machine) est PROPOSÉE puis validée par un humain — jamais automatique."],
  ["Données", "Aucune conversation client ingérée sans consentement écrit ; le pipeline darija rejette les enregistrements sans source/licence/consentement et masque téléphone/email/IBAN."],
  ["Incidents", "Alertes Telegram du studio (M1) ; journal des examens et de l'auto-audit tenu dans le dépôt du projet."],
  ["Limites déclarées", "Sandbox d'exécution JS : 4 s, sans réseau ni disque. Les simulations sont des scénarios chiffrés, pas des prédictions."],
];

export default function SlaPage() {
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" }}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>SLA & fiabilité</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>Ce qui est engagé, ce qui est seulement visé, et ce qui est explicitement exclu — la même honnêteté que dans les examens publiés.</p>
      <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
        {rows.map(([k, v]) => (
          <article key={k} style={{ border: "1px solid #262b36", borderRadius: 14, padding: 16, background: "#12151d" }}>
            <h2 style={{ margin: "0 0 6px", fontSize: 17 }}>{k}</h2>
            <p style={{ margin: 0, color: "#c8d0de", lineHeight: 1.7 }}>{v}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
