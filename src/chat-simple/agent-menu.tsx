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
   de src/graph/team.ts (Intake → Writer).

   Style « Personal AI Buddy » (demande du propriétaire) : panneau noir, puce
   lime, une carte par agent avec son orbe, son rôle, et « Talk → ». */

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

function Card({ name, role, href, robot }: { name: string; role: string; href: string; robot: string }) {
  return (
    <Link href={href} className="zam-card">
      <img className="zam-orb zam-orb--robot" src={robot} alt="" width={46} height={46} loading="lazy" />
      <span className="zam-card-text">
        <b>{name}</b>
        <span>{role}</span>
      </span>
      <span className="zam-talk" aria-hidden>Talk →</span>
    </Link>
  );
}

export function AgentMenu({ variant = "floating" }: { variant?: "floating" | "tool" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const total = 1 + GRAPH_NODES.length + CREW.length + ROLES.length + ROSTER.length + AGENT_PRODUCTS.length;

  const needle = query.trim().toLowerCase();
  const matches = (name: string, role: string) => !needle || name.toLowerCase().includes(needle) || role.toLowerCase().includes(needle);
  const graph = GRAPH_NODES.filter((n) => matches(n, "Nœud du graphe"));
  const crew = CREW.filter((a) => matches(a.name, a.role.fr));
  const roles = ROLES.filter((r) => matches(r.name, r.title.fr));
  const roster = ROSTER.filter((w) => matches(w.name, w.role));
  const products = AGENT_PRODUCTS.filter((p) => matches(p.name, p.role));
  const nothing = needle && !graph.length && !crew.length && !roles.length && !roster.length && !products.length;

  return (
    <>
      {variant === "tool" ? (
        <button
          type="button"
          className="rt-tool"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          title={`Agents (${total}) — tous les agents du studio`}
          aria-label={`Agents (${total})`}
        >
          🤖<span className="rt-tool-label">Agents · {total}</span>
        </button>
      ) : (
        <button type="button" className="zam-btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
          🤖 AGENT
          <span className="zam-count">{total}</span>
        </button>
      )}

      {open && (
        <div className="zam-overlay" role="dialog" aria-modal="true" aria-label="Tous les agents" onClick={() => setOpen(false)}>
          <div className="zam-panel zam-panel--buddy" onClick={(e) => e.stopPropagation()}>
            <div className="zam-head">
              <span className="zam-chip">Personal AI Buddy</span>
              <button type="button" className="zam-x" onClick={() => setOpen(false)} aria-label="Fermer">✕</button>
            </div>
            <h2 className="zam-hello">
              How may I help <span>you today?</span>
            </h2>
            <p className="zam-sub">
              {total} agents, chacun avec sa personnalité et son rôle — choisissez le vôtre et parlez-lui.
            </p>
            <input
              className="zam-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="🔍 Chercher un agent… (sécurité, ventes, code, darija)"
              aria-label="Chercher un agent"
            />

            {!needle && (
              <>
                <Group title="L'agent principal" href="/agent">
                  <Card name="Zin Agent" role="L'agent qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé" href="/agent" robot="/robots/zin-core.webp" />
                </Group>
                <Group title="L'équipe complète · 25 agents" href="/team">
                  <Card name="Les 25 agents" role="Marketing, ventes, opérations, design, polyvalents — la carte de toute l'équipe" href="/team" robot="/robots/equipe.webp" />
                </Group>
              </>
            )}

            {graph.length ? (
              <Group title={`L'équipe graphe · ${graph.length}`} href="/agents">
                {graph.map((n) => (
                  <Card key={n} name={n} role="Nœud du graphe, checkpointé" href="/agents" robot="/robots/graphe.webp" />
                ))}
              </Group>
            ) : null}

            {crew.length ? (
              <Group title={`L'équipe · ${crew.length} agents`} href="/equipe">
                {crew.map((a) => (
                  <Card key={a.id} name={a.name} role={a.role.fr} href="/equipe" robot="/robots/equipe.webp" />
                ))}
              </Group>
            ) : null}

            {roles.length ? (
              <Group title={`Le bureau · ${roles.length} rôles`} href="/bureau">
                {roles.map((r) => (
                  <Card key={r.id} name={r.name} role={r.title.fr} href="/bureau" robot="/robots/bureau.webp" />
                ))}
              </Group>
            ) : null}

            {roster.length ? (
              <Group title={`La boucle · ${roster.length} workers`} href="/agents">
                {roster.map((w) => (
                  <Card key={w.id} name={w.name} role={w.role} href="/agents" robot="/robots/ouvrier.webp" />
                ))}
              </Group>
            ) : null}

            {products.length ? (
              <Group title="Agents produits" href="/nexus">
                {products.map((p) => (
                  <Card key={p.name} name={p.name} role={p.role} href={p.href} robot="/robots/produit.webp" />
                ))}
              </Group>
            ) : null}

            {nothing ? <p className="zam-empty">Aucun agent ne correspond à « {query} » — essayez un autre mot.</p> : null}
          </div>
        </div>
      )}
    </>
  );
}
