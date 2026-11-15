"use client";

import { useState } from "react";
import Link from "next/link";

import { CREW } from "@/equipe/crew";
import { AGENT_PRODUCTS } from "./agent-products";
import { ROLES } from "@/bureau/roles";
import { ROSTER } from "@/graph/loop";

/* Le bouton AGENT : un clic, et tous les agents du studio, lus dans leurs catalogues
   (src/equipe/crew.ts, src/bureau/roles.ts, src/graph/loop.ts) — aucun nom inventé,
   les comptes sont calculés depuis les listes. Les nœuds du graphe sont les labels
   de src/graph/team.ts (Intake → Writer). */

const GRAPH_NODES = ["Intake", "Planner", "Supervisor", "Researcher", "Worker", "Critic", "Approval", "Writer"];

// AGENT_PRODUCTS vit dans ./agent-products (lu aussi par l'assistant du site)


function Group({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="zam-group">
      <h3 className="zam-group-t">
        <Link href={href}>{title} →</Link>
      </h3>
      <div className="zam-grid">{children}</div>
    </section>
  );
}

function Card({ name, role, href }: { name: string; role: string; href: string }) {
  return (
    <Link href={href} className="zam-card">
      <b>{name}</b>
      <span>{role}</span>
    </Link>
  );
}

export function AgentMenu() {
  const [open, setOpen] = useState(false);
  const total = 1 + GRAPH_NODES.length + CREW.length + ROLES.length + ROSTER.length + AGENT_PRODUCTS.length;

  return (
    <>
      <button type="button" className="zam-btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        🤖 AGENT
        <span className="zam-count">{total}</span>
      </button>

      {open && (
        <div className="zam-overlay" role="dialog" aria-modal="true" aria-label="Tous les agents" onClick={() => setOpen(false)}>
          <div className="zam-panel" onClick={(e) => e.stopPropagation()}>
            <div className="zam-head">
              <h2>🤖 Tous les agents <span>{total}</span></h2>
              <button type="button" className="zam-x" onClick={() => setOpen(false)} aria-label="Fermer">✕</button>
            </div>

            <Group title={`L'équipe complète · 25 agents`} href="/team">
              <Card name="Les 25 agents" role="Marketing, ventes, opérations, design, polyvalents — la carte de toute l'équipe" href="/team" />
            </Group>
            <Group title="L'agent principal" href="/agent">
              <Card name="Zin Agent" role="L'agent qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé" href="/agent" />
            </Group>

            <Group title={`L'équipe graphe · ${GRAPH_NODES.length} nœuds`} href="/agents">
              {GRAPH_NODES.map((n) => (
                <Card key={n} name={n} role="Nœud du graphe, checkpointé" href="/agents" />
              ))}
            </Group>

            <Group title={`L'équipe · ${CREW.length} agents`} href="/equipe">
              {CREW.map((a) => (
                <Card key={a.id} name={a.name} role={a.role.fr} href="/equipe" />
              ))}
            </Group>

            <Group title={`Le bureau · ${ROLES.length} rôles`} href="/bureau">
              {ROLES.map((r) => (
                <Card key={r.id} name={r.name} role={r.title.fr} href="/bureau" />
              ))}
            </Group>

            <Group title={`La boucle · ${ROSTER.length} workers`} href="/agents">
              {ROSTER.map((w) => (
                <Card key={w.id} name={w.name} role={w.role} href="/agents" />
              ))}
            </Group>

            <Group title="Agents produits" href="/nexus">
              {AGENT_PRODUCTS.map((p) => (
                <Card key={p.name} name={p.name} role={p.role} href={p.href} />
              ))}
            </Group>
          </div>
        </div>
      )}
    </>
  );
}
