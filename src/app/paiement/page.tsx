import type { Metadata } from "next";

import { PaiementClient } from "@/paiement-ui/paiement-client";

export const metadata: Metadata = {
  title: "Paiement Direct & Activation Automatique (CMI Maroc / Stripe) — Luxora Studio",
  description:
    "Abonnement entreprise ChatAgent & Luxora Studio par CMI Maroc 3D Secure ou Stripe International. Activation automatique immédiate du compte, des jetons IA et facture TTC.",
  alternates: { canonical: "/paiement" },
  robots: { index: true, follow: true },
};

export default function PaiementPage() {
  return (
    <main style={{ minHeight: "100dvh", background: "#090c14" }}>
      <PaiementClient />
    </main>
  );
}
