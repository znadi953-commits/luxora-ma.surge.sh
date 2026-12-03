import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { currentUser, isAdmin } from "@/auth/current";
import { DashboardClient } from "./dashboard-client";

import "./dashboard.css";

export const metadata: Metadata = { title: "Dashboard — Luxora Studio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* Le dashboard du studio, façon Helios Investments : fenêtre de verre violette,
   barre latérale, cartes d'activité et courbe de performance — alimenté par
   les vraies données du compte (solde de tokens + journal d'activité). */

export default async function DashboardPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard");
  return (
    <DashboardClient
      name={user.name || user.email.split("@")[0] || "Studio"}
      email={user.email}
      tokens={isAdmin(user) ? null : Number(user.tokens)}
      plan={isAdmin(user) ? "Admin" : user.plan || "free"}
    />
  );
}
