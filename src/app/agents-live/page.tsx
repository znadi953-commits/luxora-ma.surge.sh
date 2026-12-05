import type { Metadata } from "next";

import { AgentsLiveRoom } from "@/agents-live/room";
import { loadLiveAgents } from "@/agents-live/load";

import "@/app/base.css";

import "./agents-live.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Zin Live — Zin (default) · Le Grand Chef — كل وكلاء الستوديو",
  description:
    "Salle live du studio : les 48 agents du chat + l’équipe technique (Neon live_agents) — parlez à voix haute, chaque agent a son domaine et son code d’appel ; la demande part directement au chat. P2P WebRTC entre humains, appel voix avec l’agent dans l’app.",
  robots: { index: false, follow: false },
};

export default async function AgentsLivePage() {
  const agents = await loadLiveAgents();
  return <AgentsLiveRoom agents={agents} />;
}
