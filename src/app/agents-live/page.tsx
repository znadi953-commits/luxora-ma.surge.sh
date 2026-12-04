import type { Metadata } from "next";

import { AgentsLiveRoom } from "@/agents-live/room";
import { loadLiveAgents } from "@/agents-live/load";

import "@/app/base.css";

import "./agents-live.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Zin Live — Agents de conduite d’activité technique",
  description:
    "Salle live du studio : sept agents techniques en temps réel — Le Grand Chef (كبير الموقع), DevOps, Guard sécurité, Réceptionniste, Qualité, Metrics, Content Factory. Parlez-leur au micro, ils répondent à voix haute, et voyez-vous en P2P.",
  robots: { index: false, follow: false },
};

export default async function AgentsLivePage() {
  const agents = await loadLiveAgents();
  return <AgentsLiveRoom agents={agents} />;
}
