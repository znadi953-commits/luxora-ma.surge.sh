import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";

import { shellFont } from "@/app-shell/font";
import { TEAM_GROUPS, TEAM_TOTAL } from "@/team-hub/agents";

import "@/team-hub/team.css";

/* /team — les 25 agents comme une équipe : 5 groupes, 25 cartes, noms du studio.
   Chaque carte ouvre la vraie page qui fait le travail décrit. Le compte (25)
   est calculé depuis la liste, jamais tapé à la main ici. */

const inter = Inter({ subsets: ["latin"], variable: "--font-ohf-inter", display: "swap" });

export const metadata: Metadata = {
  title: "L'équipe — 25 agents",
  description:
    "25 agents qui travaillent comme une équipe : marketing, ventes, opérations, design et polyvalents. Chaque carte ouvre la page réelle du studio qui fait le travail.",
  robots: { index: false, follow: false },
};

export default function TeamPage() {
  return (
    <div className={`${shellFont.variable} ${inter.variable}`} style={{ background: "#f6f9f4", minHeight: "100dvh" }}>
      <main className="zth">
        <header className="zth-head">
          <p className="zth-kicker">🤝 One team</p>
          <h1>{TEAM_TOTAL} agents. Une équipe.</h1>
          <p className="zth-sub">Marketing, ventes, opérations, design et polyvalents — chaque agent a sa carte, son rôle, et la vraie page qui fait le travail. Automate more. Collaborate better. Grow faster.</p>
          <nav className="zth-nav" aria-label="Groupes">
            {TEAM_GROUPS.map((g) => (
              <a key={g.id} href={`#${g.id}`}>{g.title}</a>
            ))}
          </nav>
        </header>

        {TEAM_GROUPS.map((group, gi) => (
          <section key={group.id} id={group.id} className="zth-group">
            <h2><span>{group.title}</span><em>{group.agents.length} agents</em></h2>
            <div className="zth-grid">
              {group.agents.map((agent, ai) => (
                <Link key={agent.name} href={agent.href} className="zth-card">
                  <span className="zth-num">{gi * 5 + ai + 1}</span>
                  <span className="zth-ico" aria-hidden>{agent.icon}</span>
                  <b>{agent.name}</b>
                  <span className="zth-role">{agent.role}</span>
                  {agent.auth ? <span className="zth-lock">🔒 Compte requis</span> : null}
                  <span className="zth-open">Ouvrir →</span>
                </Link>
              ))}
            </div>
          </section>
        ))}

        <p className="zth-foot">Les agents spécialisés vivent aussi dans le chat : bouton <b>🤖 AGENT</b> sur <Link href="/chat">/chat</Link> — Phone Guard, Réceptionniste WhatsApp, Production &amp; Maintenance.</p>
      </main>
    </div>
  );
}
