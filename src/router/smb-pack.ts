/* M6 — Pack SMB Casablanca (pilotable sans attendre CMI : devis/proforma M5).
   Dix flux prêts pour les commerces et ateliers du Maroc, chacun relié à une
   capacité RÉELLE du studio (route ou agent existant), formulé en darija
   d'accueil. Aucun flux ne promet une intégration qui n'existe pas. */

export type SmbWorkflow = {
  id: string;
  sector: string;
  title: string;
  darijaHook: string;
  capability: string;
  kpi: string;
};

export const SMB_PACK: SmbWorkflow[] = [
  { id: "commerce-prix", sector: "Commerce", title: "Réponses prix/stock en darija", darijaHook: "شحال الثمن؟ واش مازال متوفر؟", capability: "Chat + seed darija (intents commerce_prix/stock)", kpi: "temps de première réponse < 1 min" },
  { id: "livraison-cod", sector: "Commerce", title: "Livraison + paiement à la livraison", darijaHook: "كتوصلو لكازا؟ والدفع عند الاستلام؟", capability: "Intents livraison/paiement du corpus darija", kpi: "% commandes confirmées" },
  { id: "factures-proforma", sector: "Commerce", title: "Devis et factures proforma MAD", darijaHook: "بغيت فاتورة بهاد الثمن", capability: "/api/pricing (quote + proforma)", kpi: "devis émis / semaine" },
  { id: "support-retours", sector: "Support", title: "Retours et litiges cadrés", darijaHook: "وصلني مكسّر، شنو ندير؟", capability: "Spécialiste Support & Dispute + intent support_retour", kpi: "litiges clos sans escalade" },
  { id: "contenu-promo", sector: "Marketing", title: "Contenu promo darija/FR", darijaHook: "كاينة شي برومو هاد الأسبوع؟", capability: "Spécialiste Content & Social + intent promo", kpi: "posts publiés / semaine" },
  { id: "relances-telegram", sector: "Atelier", title: "Alertes et relances Telegram", darijaHook: "صيفط ليا تنبيه ملي تكمل الخدمة", capability: "/api/telegram (bot studio, M1 activé)", kpi: "alertes livrées / jour" },
  { id: "suivi-iot", sector: "Atelier", title: "Suivi capteurs d'atelier (pilot)", darijaHook: "الماكينة سخونة؟ شنو واقع؟", capability: "/api/iot + analyse télémétrie (seuils)", kpi: "alertes critiques traitées" },
  { id: "devis-rapides", sector: "Services", title: "Devis rapides avec marge calculée", darijaHook: "حسب ليا الهامش ديال هاد الخدمة", capability: "Frontier ROI/marges (calcul déterministe)", kpi: "marge moyenne par devis" },
  { id: "agenda-rdv", sector: "Services", title: "Prise de rendez-vous darija", darijaHook: "بغيت نحجز موعد غدا فالصباح", capability: "Intent rendez_vous du corpus darija", kpi: "RDV confirmés / semaine" },
  { id: "revue-qualite", sector: "Tous", title: "Revue qualité mensuelle du chat", darijaHook: "كيفاش كان الأداء هاد الشهر؟", capability: "/chat-quality + auto-audit du studio", kpi: "score d'examen maintenu ≥ 90 %" },
];

export function packPriceMad(): { monthly: number; note: string } {
  return { monthly: 199, note: "Plan Atelier 199 MAD/mois (M5) — proforma tant que CMI n'est pas activé." };
}
