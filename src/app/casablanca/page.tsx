import type { Metadata } from "next";

import { CasablancaClient } from "@/casablanca/casablanca-client";

export const metadata: Metadata = {
  title: "BNI CASA — Bni la ville de Casablanca (city builder) | Zin",
  description:
    "Construis ta ville de Casablanca : routes, maisons terracotta, دكاكين, قهاوي, جامع الحسن التاني, ترامواي — fais grandir درب السلطان حتى تصل 50 000 نسمة. Un city builder gratuit, dans le navigateur, inspiré de la nouvelle scène marocaine du build.",
  openGraph: {
    title: "BNI CASA — Casablanca city builder",
    description: "كازا … بْني المدينة : over-time growth, events darji, budget DH, du درب السلطان jusqu'à العاصمة الاقتصادية.",
    type: "website",
  },
};

export default function CasablancaPage() {
  return <CasablancaClient />;
}
