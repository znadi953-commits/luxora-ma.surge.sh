/**
 * src/finops/budget-guard.ts
 * Deloitte 2026 "FinOps for Agents" — Deterministic MAD & Token Quota Guard.
 * Protects Luxora Studio's unit economics on the 99 / 199 / 299 MAD plans:
 *   - Prevents runaway multi-agent loops (max steps & per-run MAD ceiling)
 *   - Enforces monthly AI compute budget well below subscription price
 *   - Zero LLM dependency: pure arithmetic rules in code
 */

export type LuxoraPlanTier = "free" | "starter" | "atelier" | "studio";

export interface PlanQuotaPolicy {
  planPriceMad: number;
  monthlyComputeCapMad: number;
  perRunCapMad: number;
  maxToolCallsPerRun: number;
}

export const LUXORA_PLAN_QUOTAS: Record<LuxoraPlanTier, PlanQuotaPolicy> = {
  free: {
    planPriceMad: 0,
    monthlyComputeCapMad: 3.0,
    perRunCapMad: 0.35,
    maxToolCallsPerRun: 4,
  },
  starter: {
    planPriceMad: 99,
    monthlyComputeCapMad: 25.0, // Keeps >=74% gross margin on 99 MAD/month
    perRunCapMad: 1.5,
    maxToolCallsPerRun: 10,
  },
  atelier: {
    planPriceMad: 199,
    monthlyComputeCapMad: 60.0, // Keeps >=70% gross margin on 199 MAD/month
    perRunCapMad: 3.5,
    maxToolCallsPerRun: 20,
  },
  studio: {
    planPriceMad: 299,
    monthlyComputeCapMad: 105.0, // Keeps >=65% gross margin on 299 MAD/month
    perRunCapMad: 8.0,
    maxToolCallsPerRun: 40,
  },
};

// Approximate provider cost per 1M tokens converted to MAD (1 USD ≈ 10.0 MAD)
export const PROVIDER_RATES_MAD_PER_1K: Record<string, { input: number; output: number }> = {
  "gemini-2.5-flash": { input: 0.0015, output: 0.006 },
  "gpt-4o-mini": { input: 0.0015, output: 0.006 },
  "hf-inference-free": { input: 0, output: 0 },
  "ollama-local": { input: 0, output: 0 },
};

export function estimateRunCostMad(
  provider: string,
  promptTokens: number,
  completionTokens: number
): number {
  const rate = PROVIDER_RATES_MAD_PER_1K[provider] ?? { input: 0.003, output: 0.012 };
  const cost = (promptTokens / 1000) * rate.input + (completionTokens / 1000) * rate.output;
  return Number(Math.max(0, cost).toFixed(4));
}

export interface BudgetCheckResult {
  allowed: boolean;
  reason?: "MONTHLY_CAP_EXCEEDED" | "PER_RUN_CAP_EXCEEDED" | "MAX_TOOL_CALLS_EXCEEDED";
  remainingMad: number;
  policy: PlanQuotaPolicy;
}

export function checkAgentBudget(params: {
  tier: LuxoraPlanTier;
  spentThisMonthMad: number;
  currentRunSpentMad: number;
  currentRunToolCalls: number;
}): BudgetCheckResult {
  const policy = LUXORA_PLAN_QUOTAS[params.tier];
  const remainingMad = Number(
    Math.max(0, policy.monthlyComputeCapMad - params.spentThisMonthMad).toFixed(4)
  );

  if (params.spentThisMonthMad >= policy.monthlyComputeCapMad) {
    return { allowed: false, reason: "MONTHLY_CAP_EXCEEDED", remainingMad: 0, policy };
  }
  if (params.currentRunSpentMad > policy.perRunCapMad) {
    return { allowed: false, reason: "PER_RUN_CAP_EXCEEDED", remainingMad, policy };
  }
  if (params.currentRunToolCalls >= policy.maxToolCallsPerRun) {
    return { allowed: false, reason: "MAX_TOOL_CALLS_EXCEEDED", remainingMad, policy };
  }

  return { allowed: true, remainingMad, policy };
}
