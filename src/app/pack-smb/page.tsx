import type { Metadata } from "next";

import { SMB_PACK, packPriceMad } from "@/router/smb-pack";

export const metadata: Metadata = {
  title: "Pack SMB Casablanca — Luxora Studio",
  description: "Dix flux prêts pour commerces et ateliers marocains : darija, devis MAD, Telegram, IoT, qualité — 199 MAD/mois en proforma.",
};

export default function PackSmbPage() {
  const price = packPriceMad();
  return (
    <main style={{ maxWidth: 980, margin: "0 auto", padding: "32px 16px 64px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" }}>
      <h1 style={{ fontSize: 30, margin: "8px 0" }}>Pack SMB Casablanca — للتجارة والورشات</h1>
      <p style={{ color: "#9aa3b2", lineHeight: 1.7 }}>{price.note} Chaque flux est relié à une capacité réelle du studio, avec son KPI de pilotage.</p>
      <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
        {SMB_PACK.map((w) => (
          <article key={w.id} style={{ border: "1px solid #262b36", borderRadius: 14, padding: 16, background: "#12151d" }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{w.title} <span style={{ color: "#7f8a9c", fontSize: 13 }}>· {w.sector}</span></h2>
            <p style={{ margin: "4px 0", fontSize: 17 }}>« {w.darijaHook} »</p>
            <p style={{ margin: "4px 0", color: "#9aa3b2" }}>Capacité : {w.capability}</p>
            <p style={{ margin: "4px 0", color: "#8fd0a0" }}>KPI : {w.kpi}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
