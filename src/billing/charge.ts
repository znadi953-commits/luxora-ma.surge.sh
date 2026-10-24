import { isAdmin, unauthorized, userFromRequest } from "@/auth/current";
import { addTokens, spendTokens, spendUpTo, type UserRow } from "@/auth/users";
import { getPricing } from "@/db/settings";

import { FEATURES, formatTokens, type Feature } from "./catalog";

/* Charging tokens for a job. Charge first (atomic, so the balance never goes below zero), then
   refund automatically when the job fails. The site admin uses everything for free. */

export type Charge = {
  user: UserRow;
  amount: number;
  balance: number | null;
  /** Gives the tokens back (failed job). Safe to call more than once. */
  refund: (reason?: string) => Promise<void>;
  /** Takes extra tokens later in the same job (e.g. a chat reply that turned into a website);
      when the balance is lower, takes what is left. Returns the new balance (null for admins). */
  extra: (feature: Feature, units?: number, note?: string) => Promise<number | null>;
  headers: Record<string, string>;
  /** Takes more tokens for a later part of the same job only if the balance covers them. */
  take: (parts: { feature: Feature; units?: number }[], note?: string) => Promise<{ ok: boolean; amount: number; balance: number | null }>;
  /** Gives back tokens taken with take() (that part failed). */
  giveBack: (amount: number, feature: Feature, reason?: string) => Promise<void>;
};

export function featureLabel(feature: Feature): string {
  return FEATURES.find((item) => item.id === feature)?.label ?? feature;
}

export function outOfTokens(needed: number, balance: number): Response {
  return Response.json(
    {
      error: `Not enough tokens — this needs ${formatTokens(needed)} and you have ${formatTokens(balance)}. Top up on the Billing page.`,
      code: "tokens",
      needed,
      balance,
    },
    { status: 402, headers: { "X-Tokens-Balance": String(balance) } },
  );
}

/** Price of `units` of each feature, from the admin's price list. */
export async function priceOf(parts: { feature: Feature; units?: number }[]): Promise<number> {
  const pricing = await getPricing();
  return parts.reduce((sum, part) => sum + Math.ceil(pricing.costs[part.feature] * Math.max(0, part.units ?? 1)), 0);
}

export async function chargeUser(user: UserRow, parts: { feature: Feature; units?: number }[], note = ""): Promise<Charge | Response> {
  const admin = isAdmin(user);
  const amount = admin ? 0 : await priceOf(parts);
  const feature = parts[0]?.feature ?? "chat";
  let balance: number | null = admin ? null : Number(user.tokens);
  if (amount > 0) {
    const result = await spendTokens(user.id, amount, feature, note || featureLabel(feature));
    if (!result.ok) return outOfTokens(amount, result.balance);
    balance = result.balance;
  }
  let refunded = false;
  const charge: Charge = {
    user,
    amount,
    balance,
    headers: balance === null ? {} : { "X-Tokens-Balance": String(balance) },
    refund: async (reason = "") => {
      if (refunded || amount <= 0) return;
      refunded = true;
      await addTokens(user.id, amount, "refund", reason ? `Refund: ${reason}`.slice(0, 200) : `Refund: ${featureLabel(feature)} failed`, feature).catch(() => null);
    },
    extra: async (extraFeature, units = 1, extraNote = "") => {
      if (admin) return null;
      const extraAmount = await priceOf([{ feature: extraFeature, units }]);
      if (extraAmount <= 0) return charge.balance;
      charge.balance = await spendUpTo(user.id, extraAmount, extraFeature, extraNote || featureLabel(extraFeature));
      return charge.balance;
    },
    take: async (moreParts, moreNote = "") => {
      if (admin) return { ok: true, amount: 0, balance: null };
      const moreAmount = await priceOf(moreParts);
      if (moreAmount <= 0) return { ok: true, amount: 0, balance: charge.balance };
      const moreFeature = moreParts[0]?.feature ?? feature;
      const result = await spendTokens(user.id, moreAmount, moreFeature, moreNote || featureLabel(moreFeature));
      if (result.ok) charge.balance = result.balance;
      return { ok: result.ok, amount: moreAmount, balance: result.balance };
    },
    giveBack: async (backAmount, backFeature, reason = "") => {
      if (admin || backAmount <= 0) return;
      const balance = await addTokens(user.id, backAmount, "refund", reason ? `Refund: ${reason}`.slice(0, 200) : `Refund: ${featureLabel(backFeature)} failed`, backFeature).catch(() => null);
      if (balance !== null) charge.balance = balance;
    },
  };
  return charge;
}

/** For API routes: signed-in check + charge in one step. Returns a Response to send back on failure. */
export async function chargeRequest(request: Request, parts: { feature: Feature; units?: number }[], note = ""): Promise<Charge | Response> {
  const user = await userFromRequest(request);
  if (!user) return unauthorized();
  return chargeUser(user, parts, note);
}
