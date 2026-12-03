import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pilote IoT atelier — Luxora Studio",
  description: "Pilote IoT Luxora : télémétrie ESP32 seuillée, alertes Telegram, diagnostic proposé — jamais d'ordre automatique aux machines.",
};

const steps: [string, string][] = [
  ["1. Capteur", "ESP32 (ou équivalent) envoie batterie, tension et température via /api/iot avec le jeton d'appareil du studio (activé en production, M1)."],
  ["2. Seuils déterministes", "L'analyse classe chaque relevé (ok / attention / critique) par règles écrites — pas un modèle qui devine. Batterie < 15 % ou tension anormale = critique."],
  ["3. Alerte humaine", "Les critiques partent en alerte Telegram au propriétaire de l'atelier (bot studio). Un humain décide ; le système ne touche à aucune machine."],
  ["4. Revue pilote", "Après 30 jours : relevés traités, alertes réelles vs fausses, temps de réaction — publiés dans l'examen public si l'atelier l'accepte."],
];

export default function IotPilotePage() {
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" }}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>Pilote IoT — ورشة تجريبية</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>
        L'infrastructure est en production (ingestion protégée par jeton, analyse par seuils, alertes).
        Ce qui manque pour démarrer : <strong style={{ color: "#eef1f6" }}>un premier atelier partenaire</strong> — voir /partenaires.
      </p>
      <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
        {steps.map(([t, b]) => (
          <article key={t} style={{ border: "1px solid #262b36", borderRadius: 14, padding: 16, background: "#12151d" }}>
            <h2 style={{ margin: "0 0 6px", fontSize: 17 }}>{t}</h2>
            <p style={{ margin: 0, color: "#c8d0de", lineHeight: 1.7 }}>{b}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
