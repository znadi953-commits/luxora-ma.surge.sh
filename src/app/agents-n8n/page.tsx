import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";

import { shellFont } from "@/app-shell/font";
import { TEAM_GROUPS } from "@/team-hub/agents";

import "@/team-hub/team.css";

/* /agents-n8n — la bibliothèque d'agents vue comme sur le canvas n8n :
   chaque agent est un bloc (icône, nom, rôle) que le client copie dans son projet.
   Les fichiers JSON/ZIP sont servis depuis /agents-n8n/ (public). */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Bibliothèque d'agents n8n — prêts à copier",
  description:
    "28 agents en blocs n8n : icône, nom, prompt et modèle. Importez la bibliothèque, copiez l'agent voulu dans votre projet, branchez votre trigger.",
  robots: { index: false, follow: false },
};

const SPECIALIZED = [
  { icon: "🛡️", name: "Phone Guard", role: "Support sécurité téléphone (prompt réel du site)", href: "/phone-guard" },
  { icon: "📅", name: "Réceptionniste WhatsApp", role: "Rendez-vous cliniques, dentistes, salons, auto-écoles (prompt réel)", href: "/receptionniste" },
  { icon: "🏭", name: "Production & Maintenance", role: "Pannes usine → ticket, alerte, production (prompt réel)", href: "/production" },
];

export default function AgentsN8nPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#f6f9f4", minHeight: "100dvh" }}>
      <main className="zth">
        <header className="zth-head">
          <p className="zth-kicker">🧩 Bibliothèque n8n</p>
          <h1>Les agents, en blocs prêts à copier.</h1>
          <p className="zth-sub">Importez la bibliothèque dans n8n, choisissez un agent, copiez ses deux nœuds (Agent + Modèle) dans votre projet, branchez votre trigger et vos credentials.</p>
          <div className="zth-nav">
            <a href="/agents-n8n/zin-agents-library-n8n.json" download>⬇ Bibliothèque complète (JSON)</a>
            <a href="/agents-n8n/zin-agents-individuels.zip" download>⬇ 28 agents individuels (ZIP)</a>
          </div>
          <p className="zth-sub" style={{ fontSize: 13 }}>Workflows complets : <a href="/agents-n8n/phone-guard-n8n.json" download>Phone Guard</a> · <a href="/agents-n8n/receptionniste-whatsapp-n8n.json" download>Réceptionniste</a> · <a href="/agents-n8n/production-maintenance-n8n.json" download>Production</a></p>
        </header>

        {TEAM_GROUPS.map((group, gi) => (
          <section key={group.id} className="zth-group">
            <h2><span>{group.title}</span><em>{group.agents.length} agents</em></h2>
            <div className="zth-grid">
              {group.agents.map((agent, ai) => (
                <div key={agent.name} className="zth-card">
                  <span className="zth-num">{gi * 5 + ai + 1}</span>
                  <span className="zth-ico" aria-hidden>{agent.icon}</span>
                  <b>{agent.name}</b>
                  <span className="zth-role">{agent.role}</span>
                  <span className="zth-open"><Link href={agent.href}>Voir la page →</Link></span>
                </div>
              ))}
            </div>
          </section>
        ))}

        <section className="zth-group">
          <h2><span>Spécialisés</span><em>{SPECIALIZED.length} agents</em></h2>
          <div className="zth-grid">
            {SPECIALIZED.map((agent) => (
              <div key={agent.name} className="zth-card">
                <span className="zth-ico" aria-hidden>{agent.icon}</span>
                <b>{agent.name}</b>
                <span className="zth-role">{agent.role}</span>
                <span className="zth-open"><Link href={agent.href}>Voir la page →</Link></span>
              </div>
            ))}
          </div>
        </section>

        <p className="zth-foot">Dans n8n, chaque bloc ci-dessus existe comme sticky coloré + nœud Agent + nœud Modèle déjà reliés.</p>
      </main>
    </div>
  );
}
