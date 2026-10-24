import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/app-shell/auth-form";
import { shellFont } from "@/app-shell/font";
import { currentUser } from "@/auth/current";
import { getPricing } from "@/db/settings";

import "@/app-shell/shell.css";

export const metadata: Metadata = {
  title: "Create your free account",
  description: "Join Zin free and get tokens to try the AI agent, chat, website builder, image and video studio.",
};
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (await currentUser().catch(() => null)) redirect("/home");
  const pricing = await getPricing();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AuthForm mode="signup" bonus={pricing.signupBonus} />
    </div>
  );
}
