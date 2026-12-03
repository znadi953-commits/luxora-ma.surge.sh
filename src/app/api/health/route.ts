import { NextResponse } from "next/server";

import { SPECIALISTS_TOTAL } from "@/router/chat-agents48";
import { CHAT_SKILLS } from "@/router/chat-skills.generated";
import { BUILTIN_PROMPTS } from "@/chat-pro/library";
import { paymentReadiness } from "@/router/billing";

/* M12 — Santé publique du studio : compteurs réels calculés à la demande.
   Aucune donnée sensible, aucun secret — seulement l'état vérifiable. */
export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "Luxora Studio",
    time: new Date().toISOString(),
    counts: {
      specialists: SPECIALISTS_TOTAL,
      skills: CHAT_SKILLS.length,
      commands: BUILTIN_PROMPTS.length,
    },
    gates: {
      payment: paymentReadiness().status,
      telegram: process.env.TELEGRAM_BOT_TOKEN ? "configured" : "missing",
      iot: process.env.IOT_DEVICE_TOKEN ? "configured" : "missing",
      cron: process.env.CRON_SECRET ? "configured" : "missing",
    },
  });
}
