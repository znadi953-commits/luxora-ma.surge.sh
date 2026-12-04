import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { getCompanyAgentBySlug } from "@/chatagent/store";
import { CompanyPortalClient } from "@/chatagent/company-portal-client";

export const dynamic = "force-dynamic";

export async function generateMetadata(context: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await context.params;
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) return { title: "Agent introuvable — ChatAgent" };
  return {
    title: `${agent.agentName} — ${agent.companyName} | ChatAgent`,
    description: agent.welcomeMsg,
    robots: { index: false, follow: false },
  };
}

export default async function CompanyAgentPortalPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const agent = await getCompanyAgentBySlug(slug);
  if (!agent) notFound();

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "luxora-studio-blush.vercel.app";
  const proto = host.includes("localhost") || host.startsWith("127.") ? "http" : "https";
  const origin = `${proto}://${host}`;

  return <CompanyPortalClient agent={agent} origin={origin} />;
}
