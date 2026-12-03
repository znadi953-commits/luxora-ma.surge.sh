import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Examen public — Luxora Studio",
  description: "Résultats publics et datés des examens du studio : examen marocain 500 cas, examen expert de production, portes qualité du corpus darija.",
};

const exams: { title: string; result: string; detail: string; date: string }[] = [
  { title: "Examen marocain (déterministe, sans modèle)", result: "500/500", detail: "Aiguillage spécialistes FR/darija, modes de fonctionnement, garde anti-collision root-cause, mémoire par projet, frontière éthique/injection, calculs frontier. Porte : ≥ 90 % et 0 défaut A1.", date: "2026-11-19" },
  { title: "Examen expert de production (questions difficiles)", result: "29/30", detail: "Architecture multi-agents 5/5 (défaut A1 corrigé en M3), sécurité agentique 4/5, débogage et conception d'outils 5/5. Reste connu : nommer « secret » explicitement (cosmétique).", date: "2026-11-19" },
  { title: "Corpus darija v1 (authored, 100 % studio)", result: "1 021 enregistrements", detail: "12 intentions commerciales, toutes entre 5 % et 25 % du corpus ; nettoyage : 1 021 gardés / 0 rejetés (consentement, licence, déduplication, masquage PII). Cible 10k uniquement via sources licenciées.", date: "2026-11-19" },
  { title: "Activation M1 (production)", result: "3/3", detail: "CRON_SECRET (cron protégé), bot Telegram « Luxora Alerts » (message reçu), IOT_DEVICE_TOKEN (/api/iot protégé) — vérifiés en production.", date: "2026-11-19" },
];

export default function ExamenPublicPage() {
  return (
    <main style={{ maxWidth: 920, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" }}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>Examen public — النتائج المعلنة</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>Uniquement des résultats exécutés et datés. Les cibles (clients, revenus) ne sont jamais publiées comme des résultats.</p>
      <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
        {exams.map((e) => (
          <article key={e.title} style={{ border: "1px solid #262b36", borderRadius: 14, padding: 18, background: "#12151d" }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{e.title}</h2>
            <p style={{ margin: "4px 0", fontSize: 22, color: "#8fd0a0" }}>{e.result}</p>
            <p style={{ margin: "4px 0", color: "#c8d0de", lineHeight: 1.7 }}>{e.detail}</p>
            <p style={{ margin: 0, color: "#7f8a9c", fontSize: 13 }}>Exécuté le {e.date} — harnais conservés dans le dépôt du projet.</p>
          </article>
        ))}
      </div>
    </main>
  );
}
