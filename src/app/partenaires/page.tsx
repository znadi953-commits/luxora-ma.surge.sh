import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Partenaires — Luxora Studio",
  description: "Programme partenaires Luxora Studio pour agences, formateurs et intégrateurs au Maroc : pack SMB, revendeurs, ateliers IoT pilotes.",
};

const tracks: { title: string; body: string; cta: string }[] = [
  { title: "Agences & freelances", body: "Revendez le Pack SMB Casablanca à vos clients commerces : vous gardez la relation, Luxora fournit chat darija, devis MAD et alertes Telegram.", cta: "Demander le kit partenaire" },
  { title: "Formateurs & écoles", body: "Ateliers d'initiation : examen marocain du studio comme support pédagogique (aiguillage, sécurité, calculs) — résultats publics, rien d'inventé.", cta: "Proposer un atelier" },
  { title: "Ateliers & industriels (pilote IoT)", body: "Un premier atelier pilote : capteurs ESP32, télémétrie seuillée, alertes — diagnostic proposé, jamais d'ordre automatique aux machines.", cta: "Candidater comme atelier pilote" },
  { title: "Intégrateurs paiement", body: "Préparation CMI : devis/proforma dès aujourd'hui, encaissement dès l'activation du compte marchand du client.", cta: "Parler intégration" },
];

export default function PartenairesPage() {
  return (
    <main style={{ maxWidth: 940, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" }}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>Partenaires — شركاء</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>Quatre voies, un même principe : ce qui est livré est démontrable dans le produit, le reste est écrit comme « en cours ».</p>
      <div style={{ display: "grid", gap: 12, marginTop: 18, gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" }}>
        {tracks.map((t) => (
          <article key={t.title} style={{ border: "1px solid #262b36", borderRadius: 14, padding: 18, background: "#12151d" }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>{t.title}</h2>
            <p style={{ margin: "0 0 12px", color: "#c8d0de", lineHeight: 1.7 }}>{t.body}</p>
            <a href="/support" style={{ color: "#8fb7ff" }}>{t.cta} →</a>
          </article>
        ))}
      </div>
    </main>
  );
}
