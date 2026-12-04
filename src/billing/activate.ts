import { randomBytes } from "node:crypto";

import { hashPassword } from "@/auth/password";
import { addTokens, createUser, getUserByEmail, getUserById, normalizeEmail, type UserRow } from "@/auth/users";
import type { BillingProviderId } from "@/db/settings";

import { recordPayment, setPlan } from "./core";

export type ActivationInput = {
  paymentId: string;
  provider: BillingProviderId | "admin";
  userId?: string | null;
  email?: string | null;
  companyName?: string | null;
  itemId: string;
  kind: "plan" | "pack";
  months: number;
  tokens: number;
  amountCents: number;
  currency: string;
  amountMad: number;
  customerId?: string | null;
  subscriptionId?: string | null;
  portalUrl?: string | null;
};

export type OfficialInvoice = {
  invoiceNumber: string;
  paymentId: string;
  provider: string;
  issuedAt: string;
  clientName: string;
  clientEmail: string;
  planId: string;
  months: number;
  tokensCredited: number;
  htMad: number;
  tvaMad: number;
  ttcMad: number;
  paidAmount: number;
  paidCurrency: string;
  renewsAt: string | null;
  autoProvisionedAccount: boolean;
};

export type ActivationResult = {
  ok: true;
  alreadyProcessed: boolean;
  userId: string;
  email: string;
  plan: string;
  planStatus: string;
  tokensBalance: number;
  renewsAt: string | null;
  invoice: OfficialInvoice;
};

async function resolveOrCreateCustomer(input: { userId?: string | null; email?: string | null; companyName?: string | null }): Promise<{ user: UserRow; created: boolean }> {
  if (input.userId) {
    const byId = await getUserById(input.userId);
    if (byId) return { user: byId, created: false };
  }
  const cleanEmail = input.email ? normalizeEmail(input.email) : "";
  if (cleanEmail) {
    const byEmail = await getUserByEmail(cleanEmail);
    if (byEmail) return { user: byEmail, created: false };

    /* Zero manual intervention: if a company pays before registering, auto-provision its account! */
    const tempPass = await hashPassword(randomBytes(18).toString("base64url"));
    const created = await createUser({
      email: cleanEmail,
      name: (input.companyName || cleanEmail.split("@")[0] || "Entreprise").slice(0, 80),
      passwordHash: tempPass,
      bonus: 0,
      ip: "paid-checkout",
      device: null,
    });
    if (created !== "taken") {
      return { user: created, created: true };
    }
    const retry = await getUserByEmail(cleanEmail);
    if (retry) return { user: retry, created: false };
  }
  throw new Error("Impossible d'identifier le compte client (userId ou e-mail requis).");
}

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + Math.max(1, months));
  return d.toISOString();
}

async function notifyOwnerTelegram(invoice: OfficialInvoice): Promise<void> {
  const bot = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chat = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!bot || !chat) return;
  const text = [
    "✅ *Paiement Reçu & Compte Activé Automatiquement*",
    `• Facture : \`${invoice.invoiceNumber}\``,
    `• Client : ${invoice.clientName} (${invoice.clientEmail})`,
    `• Offre : *${invoice.planId.toUpperCase()}* (${invoice.months} mois)`,
    `• Montant : *${invoice.ttcMad.toFixed(2)} MAD TTC* (${invoice.provider.toUpperCase()})`,
    `• Jetons crédités : +${invoice.tokensCredited.toLocaleString("fr-MA")}`,
  ].join("\n");
  await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text, parse_mode: "Markdown" }),
  }).catch(() => null);
}

export async function activatePaidOrder(input: ActivationInput): Promise<ActivationResult> {
  const { user, created } = await resolveOrCreateCustomer({
    userId: input.userId,
    email: input.email,
    companyName: input.companyName,
  });

  const renewsAt = input.kind === "plan" ? addMonthsIso(input.months) : user.plan_renews_at;
  const fresh = await recordPayment({
    id: input.paymentId,
    userId: user.id,
    provider: input.provider,
    kind: input.kind,
    product: input.itemId,
    amountCents: Math.round(input.amountCents),
    currency: input.currency.toUpperCase(),
    tokens: Math.round(input.tokens),
    status: "paid",
  });

  let newBalance = Number(user.tokens);

  if (fresh) {
    const note =
      input.kind === "plan"
        ? `Activation automatique abonnement ${input.itemId.toUpperCase()} (${input.months} mois · ${input.provider.toUpperCase()})`
        : `Achat pack ${input.itemId} (${input.provider.toUpperCase()})`;

    const updatedBalance = await addTokens(
      user.id,
      Math.max(0, Math.round(input.tokens)),
      input.kind === "plan" ? "plan" : "purchase",
      note,
      null,
      input.paymentId,
    );
    if (updatedBalance !== null) newBalance = updatedBalance;

    if (input.kind === "plan") {
      await setPlan(user.id, {
        plan: input.itemId,
        status: "active",
        renewsAt,
        provider: input.provider === "admin" ? undefined : input.provider,
        customerId: input.customerId ?? undefined,
        subscriptionId: input.subscriptionId ?? undefined,
        portalUrl: input.portalUrl ?? undefined,
      });
    }
  } else {
    const latest = await getUserById(user.id);
    if (latest) newBalance = Number(latest.tokens);
  }

  const ttcMad = Math.round((input.amountMad || input.amountCents / 100) * 100) / 100;
  const htMad = Math.round((ttcMad / 1.2) * 100) / 100;
  const tvaMad = Math.round((ttcMad - htMad) * 100) / 100;
  const suffix = input.paymentId.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase();

  const invoice: OfficialInvoice = {
    invoiceNumber: `LUX-FAC-${new Date().getFullYear()}-${suffix}`,
    paymentId: input.paymentId,
    provider: input.provider,
    issuedAt: new Date().toISOString(),
    clientName: input.companyName || user.name || user.email,
    clientEmail: user.email,
    planId: input.itemId,
    months: input.months,
    tokensCredited: Math.round(input.tokens),
    htMad,
    tvaMad,
    ttcMad,
    paidAmount: Math.round(input.amountCents) / 100,
    paidCurrency: input.currency.toUpperCase(),
    renewsAt,
    autoProvisionedAccount: created,
  };

  if (fresh) {
    void notifyOwnerTelegram(invoice);
  }

  return {
    ok: true,
    alreadyProcessed: !fresh,
    userId: user.id,
    email: user.email,
    plan: input.kind === "plan" ? input.itemId : user.plan,
    planStatus: input.kind === "plan" ? "active" : user.plan_status ?? "active",
    tokensBalance: newBalance,
    renewsAt,
    invoice,
  };
}
