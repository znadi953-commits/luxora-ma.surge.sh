import type { Metadata } from "next";

import { PLANS as SUBSCRIPTIONS } from "@/router/billing";

export const metadata: Metadata = {
  title: "Plans & Services — Luxora Studio (prix en dirhams)",
  description:
    "خطط واضحة بالدرهم : 3 packs (Site vitrine 2 900 MAD, Boutique 5 900 MAD, Application web 7 900 MAD) et tous les services du studio avec leur prix de départ. Devis gratuit.",
  alternates: { canonical: "/plans" },
  robots: { index: true, follow: true },
};

/* /plans — demande du propriétaire (2026-11-30) : « خطط واضحة، بالدرهم — ga3 les services
 * li 3andna fi sit, o gad design ». Prix INDICATIFS « à partir de » validés comme base de
 * départ par le propriétaire, à confirmer par devis gratuit — jamais présentés comme
 * prix officiels définitifs. Page serveur, lisible sans JavaScript. */

const PACKS = [
  {
    name: "Pack Lancement",
    price: "4 900",
    unit: "MAD",
    note: "à partir de — site vitrine",
    accent: "#8ab4ff",
    features: [
      "Site vitrine complet (accueil, services, à propos, contact)",
      "Design UI/UX adapté à votre marque, mobile d'abord",
      "Formulaire de contact qui enregistre les demandes",
      "Carte Google sans clé + adresse en texte",
      "SEO de base + mise en ligne accompagnée",
    ],
    cta: "Choisir Lancement",
  },
  {
    name: "Pack Business",
    price: "9 900",
    unit: "MAD",
    note: "à partir de — boutique en ligne",
    accent: "#ffd166",
    popular: true,
    features: [
      "Tout le Pack Lancement",
      "Boutique : catalogue produits, panier, commande",
      "Pages produits avec photos et prix en MAD",
      "Design & identité UI/UX renforcés",
      "Formation de prise en main incluse",
    ],
    cta: "Choisir Business",
  },
  {
    name: "Pack Premium",
    price: "14 900",
    unit: "MAD",
    note: "à partir de — application web (PWA)",
    accent: "#7bf1c0",
    features: [
      "Tout le Pack Business",
      "Application web installable (PWA), comptes utilisateurs",
      "Fonctions métier : réservation, espace client, tableaux",
      "Agent IA branché sur vos données (démonstration incluse)",
      "Suivi & évolutions : premier mois offert",
    ],
    cta: "Choisir Premium",
  },
];

const SERVICES = [
  { icon: "🌐", name: "Site Vitrine", desc: "Présence sérieuse et rapide, qui inspire confiance.", price: "4 900 MAD", note: "à partir de" },
  { icon: "🛒", name: "Boutique en ligne", desc: "Catalogue, panier et commandes, prix affichés en dirhams.", price: "9 900 MAD", note: "à partir de" },
  { icon: "📱", name: "Application Web (PWA)", desc: "Installable sur téléphone, fonctionne comme une app.", price: "14 900 MAD", note: "à partir de" },
  { icon: "🎨", name: "Design & Identité UI/UX", desc: "Palette, polices, composants — un look qui vous ressemble.", price: "2 900 MAD", note: "à partir de" },
  { icon: "🖼️", name: "Photos & Images IA", desc: "Visuels produits et réseaux sociaux, prêts à publier.", price: "590 MAD", note: "la série, à partir de" },
  { icon: "🎬", name: "Vidéo IA & Publicité", desc: "Clips courts pour TikTok, Reels et annonces.", price: "890 MAD", note: "le clip, à partir de" },
  { icon: "🤖", name: "Agent IA business", desc: "Assistant qui répond à vos clients en darija, 24/7.", price: "7 900 MAD", note: "à partir de" },
  { icon: "🔧", name: "Suivi & Évolutions", desc: "Corrections, mises à jour et petites évolutions chaque mois.", price: "490 MAD", note: "par mois, à partir de" },
  { icon: "🛡️", name: "Audit sécurité + SEO", desc: "Ce que votre site répond vraiment, noté, preuve ligne par ligne.", price: "1 900 MAD", note: "à partir de" },
  { icon: "✍️", name: "Contenu — 30 pièces", desc: "Angles, scripts, couvertures et légendes prêts à publier, chaque mois.", price: "2 900 MAD", note: "par mois, à partir de" },
  { icon: "🧠", name: "Orchestration & RAG entreprise", desc: "Agents branchés sur vos documents et systèmes, évaluation mesurée, IA locale possible.", price: "24 900 MAD", note: "à partir de, sur devis après PoC" },
  { icon: "🎓", name: "Formation — 2 heures", desc: "Prendre en main vos outils et vos agents, en darija ou en français.", price: "1 900 MAD", note: "la séance, à partir de" },
];

const STEPS = [
  { n: "1", t: "On discute", d: "Vous décrivez le besoin, on pose au plus 3 questions courtes." },
  { n: "2", t: "Devis gratuit", d: "Un prix clair en MAD, confirmé par écrit avant de commencer." },
  { n: "3", t: "On construit", d: "Design, pages, fonctions — vous voyez l'avancement en direct." },
  { n: "4", t: "Contrôle & livraison", d: "Chaque bouton testé, chaque page vérifiée, puis mise en ligne." },
];

const wrap: React.CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "40px 18px 72px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" };
const muted: React.CSSProperties = { color: "#9aa3b2", lineHeight: 1.75 };
const grid: React.CSSProperties = { display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", marginTop: 22 };
const btn: React.CSSProperties = { display: "inline-block", marginTop: 14, padding: "11px 18px", borderRadius: 12, background: "#ffd166", color: "#141414", fontWeight: 700, textDecoration: "none" };
const ghost: React.CSSProperties = { display: "inline-block", marginTop: 14, marginInlineStart: 10, padding: "11px 18px", borderRadius: 12, border: "1px solid #333a4a", color: "#eef1f6", textDecoration: "none" };

export default function PlansPage() {
  return (
    <main style={wrap}>
      <p style={{ margin: 0 }}>
        <a href="/" style={{ color: "#8ab4ff", textDecoration: "none" }}>← Luxora Studio</a>
        <span style={{ color: "#5b6474" }}> · </span>
        <a href="/services" style={{ color: "#8ab4ff", textDecoration: "none" }}>Catalogue détaillé</a>
        <span style={{ color: "#5b6474" }}> · </span>
        <a href="/chat" style={{ color: "#8ab4ff", textDecoration: "none" }}>Parler à Zin</a>
      </p>

      <h1 style={{ fontSize: 34, margin: "22px 0 8px", lineHeight: 1.25 }}>خطط واضحة، بالدرهم — Plans &amp; services</h1>
      <p style={{ ...muted, maxWidth: 720 }}>
        Trois packs simples, puis <strong style={{ color: "#eef1f6" }}>tous les services du studio</strong> avec leur prix de départ en MAD.
        Grille unique du studio, calibrée sur le marché mondial (voir la note sous les services) et affichée en dirhams. Les prix sont <strong style={{ color: "#ffd166" }}>« à partir de »</strong> : le devis gratuit confirme le prix exact de votre projet, par écrit, avant tout engagement.
      </p>

      <h2 style={{ fontSize: 23, margin: "34px 0 0" }}>Les 3 packs</h2>
      <section style={grid} aria-label="Packs">
        {PACKS.map((p) => (
          <article key={p.name} style={{ border: `1px solid ${p.popular ? p.accent : "#262b36"}`, borderRadius: 18, padding: 22, background: "#12151d", position: "relative" }}>
            {p.popular ? <span style={{ position: "absolute", top: -11, insetInlineStart: 18, background: p.accent, color: "#141414", fontSize: 12, fontWeight: 800, padding: "3px 10px", borderRadius: 999 }}>LE PLUS DEMANDÉ</span> : null}
            <h3 style={{ margin: "4px 0 8px", fontSize: 20, color: p.accent }}>{p.name}</h3>
            <p style={{ fontSize: 30, margin: "0 0 2px", fontWeight: 800 }}>{p.price} <span style={{ fontSize: 16 }}>{p.unit}</span></p>
            <p style={{ ...muted, margin: "0 0 12px", fontSize: 14 }}>{p.note}</p>
            <ul style={{ margin: 0, paddingInlineStart: 18, lineHeight: 1.85, fontSize: 15 }}>
              {p.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <a href="/chat" style={btn}>{p.cta}</a>
          </article>
        ))}
      </section>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Tous les services — گا ع الخدمات</h2>
      <p style={{ ...muted, maxWidth: 720 }}>Chaque service peut se prendre seul, ou entrer dans un pack. Prix de départ en MAD, devis gratuit ensuite.</p>
      <section style={grid} aria-label="Services">
        {SERVICES.map((s) => (
          <article key={s.name} style={{ border: "1px solid #262b36", borderRadius: 16, padding: 20, background: "#12151d" }}>
            <p style={{ fontSize: 26, margin: "0 0 8px" }} aria-hidden>{s.icon}</p>
            <h3 style={{ margin: "0 0 6px", fontSize: 18 }}>{s.name}</h3>
            <p style={{ ...muted, margin: "0 0 12px", fontSize: 15 }}>{s.desc}</p>
            <p style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#ffd166" }}>{s.price}</p>
            <p style={{ ...muted, margin: "2px 0 0", fontSize: 13 }}>{s.note}</p>
          </article>
        ))}
      </section>

      <p style={{ ...muted, maxWidth: 760, marginTop: 18, fontSize: 14 }}>
        <strong style={{ color: "#eef1f6" }}>Comment ces prix sont fixés :</strong> repères du marché mondial 2025-2026 —
        un site de petite entreprise coûte 500–10 000 $ chez les freelances/agences, une boutique 3 000–20 000 $,
        un agent IA 5 000–50 000 $ selon la complexité. Cette grille se place à l'entrée professionnelle de ces
        fourchettes (≈ 10 MAD/$), en dirhams, sans les tarifs d'agence européenne — et chaque projet démarre par un devis écrit.
      </p>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Abonnements du studio — الاشتراكات</h2>
      <p style={{ ...muted, maxWidth: 720 }}>En plus des projets ci-dessus, le studio lui-même se prend en abonnement mensuel (chat darija, spécialistes, outils). Tout est au même endroit, en dirhams.</p>
      <section style={grid} aria-label="Abonnements">
        {SUBSCRIPTIONS.map((p) => (
          <article key={p.id} style={{ border: "1px solid #262b36", borderRadius: 16, padding: 20, background: "#12151d" }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 18 }}>{p.name}</h3>
            <p style={{ margin: "0 0 4px", fontSize: 24, fontWeight: 800 }}>{p.monthlyMad} MAD<span style={{ fontSize: 14, color: "#9aa3b2", fontWeight: 400 }}>/mois</span></p>
            <p style={{ ...muted, margin: "0 0 10px", fontSize: 14 }}>{p.tokens.toLocaleString("fr-MA")} jetons / mois</p>
            <ul style={{ margin: 0, paddingInlineStart: 18, lineHeight: 1.8, fontSize: 15 }}>
              {p.features.map((f) => <li key={f}>{f}</li>)}
            </ul>
            <a href={`/paiement?plan=${encodeURIComponent(p.id)}`} style={btn}>💳 Payer &amp; Activer ({p.name})</a>
          </article>
        ))}
      </section>
      <p style={{ ...muted, marginTop: 14, fontSize: 14 }}>
        Remises durée : −5 % (3 mois), −10 % (6 mois), −15 % (12 mois) · <a href="/paiement" style={{ color: "#ffd166", fontWeight: 700 }}>Paiement direct CMI Maroc 3D Secure &amp; Stripe avec activation automatique du compte →</a>
      </p>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Comment ça marche</h2>
      <section style={grid} aria-label="Méthode">
        {STEPS.map((s) => (
          <article key={s.n} style={{ border: "1px solid #262b36", borderRadius: 16, padding: 20, background: "#12151d" }}>
            <p style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800, color: "#8ab4ff" }}>Étape {s.n}</p>
            <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>{s.t}</h3>
            <p style={{ ...muted, margin: 0, fontSize: 15 }}>{s.d}</p>
          </article>
        ))}
      </section>

      <section style={{ marginTop: 42, border: "1px solid #333a4a", borderRadius: 18, padding: 24, background: "#10141d" }}>
        <h2 style={{ margin: "0 0 8px", fontSize: 22 }}>Prêt à commencer ?</h2>
        <p style={{ ...muted, margin: 0, maxWidth: 680 }}>
          Dites à Zin ce qu'il vous faut dans le chat — il parle darija — ou parcourez le catalogue détaillé du studio.
          Paiement en ligne : en cours d'activation (CMI) ; devis et factures proforma dès aujourd'hui, c'est écrit, pas caché.
        </p>
        <a href="/chat" style={btn}>💬 Parler à Zin</a>
        <a href="/services" style={ghost}>Voir le catalogue complet</a>
      </section>
    </main>
  );
}
