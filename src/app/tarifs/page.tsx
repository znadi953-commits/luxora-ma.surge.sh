import type { Metadata } from "next";

import { PLANS, paymentReadiness } from "@/router/billing";

export const metadata: Metadata = {
  title: "Tarifs — Luxora Studio",
  description: "Plans Luxora Studio en dirhams (99–299 MAD/mois) : chat darija, spécialistes, Telegram, IoT. Devis et proforma en ligne.",
};

const wrap: React.CSSProperties = { maxWidth: 980, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" };
const card: React.CSSProperties = { border: "1px solid #262b36", borderRadius: 16, padding: 20, background: "#12151d" };

export default function PricingPage() {
  const payment = paymentReadiness();
  return (
    <main style={wrap}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>Tarifs Luxora Studio — بالدرهم</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>
        Prix publics mensuels, TVA incluse. Devis immédiat via <code>/api/pricing</code>.
        {payment.cmiConfigured
          ? " Paiement CMI actif."
          : " Paiement en ligne : en cours d'activation (SARL + compte marchand CMI) — devis et factures proforma dès aujourd'hui, paiement à la livraison accepté pour les pilotes."}
      </p>
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", marginTop: 20 }}>
        {PLANS.map((p) => (
          <article key={p.id} style={card}>
            <h2 style={{ margin: "0 0 6px", fontSize: 20 }}>{p.name}</h2>
            <p style={{ fontSize: 26, margin: "0 0 4px" }}>{p.monthlyMad} MAD<span style={{ fontSize: 14, color: "#9aa3b2" }}>/mois</span></p>
            <p style={{ color: "#9aa3b2", margin: "0 0 10px" }}>{p.tokens.toLocaleString("fr-MA")} jetons / mois</p>
            <ul style={{ margin: "0 0 16px", paddingInlineStart: 18, lineHeight: 1.8 }}>
              {p.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <a href={`/paiement?plan=${encodeURIComponent(p.id)}`} style={{ display: "inline-block", padding: "10px 16px", borderRadius: 10, background: "#ffd166", color: "#141414", fontWeight: 800, textDecoration: "none" }}>
              💳 S&apos;abonner &amp; Activer ({p.monthlyMad} MAD)
            </a>
          </article>
        ))}
      </div>
      <p style={{ color: "#9aa3b2", marginTop: 22, lineHeight: 1.7 }}>
        Remises durée : −5 % (3 mois), −10 % (6 mois), −15 % (12 mois) — calculées par l'API de devis.
        Aucun engagement présenté comme encaissé tant que CMI n'est pas actif : c'est écrit, pas caché.
      </p>
    </main>
  );
}
