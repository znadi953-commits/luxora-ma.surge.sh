import type { Metadata } from "next";

import { SPECIALISTS_48 } from "@/router/chat-agents48";
import { GalleryClient, type GalleryAgent } from "@/agents-gallery/gallery-client";

export const metadata: Metadata = {
  title: "معرض الوكلاء — Luxora Studio",
  description: "Tous les spécialistes du studio en personnages interactifs : cliquez, ils s'expliquent, puis partez travailler avec eux dans le chat.",
};

/* /agents-gallery — المعرض : كل متخصص شخصية على منصّة. الضغط = شرح (نص + صوت
   المتصفح)، و« خدم معايا » كيعمّر الشات بـ prefill باسمه وكيتصيفط. الضيوف
   الخارجيين (Agency/Copilot) موسومين « ضيف » — بلا خلط مع وكلاء الاستوديو. */
export default function AgentsGalleryPage() {
  const agents: GalleryAgent[] = SPECIALISTS_48.map((a) => ({
    id: a.id,
    name: a.name,
    group: a.group,
    expertise: a.expertise,
    cannot: a.cannot,
    guest: a.id.startsWith("agency-") || a.id.startsWith("copilot-"),
  }));
  // وكلاء الاستوديو أولاً، الضيوف بعدهم
  agents.sort((x, y) => Number(x.guest) - Number(y.guest));
  return <GalleryClient agents={agents} />;
}
