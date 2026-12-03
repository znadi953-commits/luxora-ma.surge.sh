/**
 * src/obs/receipt.ts
 * Deloitte 2026 "HR for Agents" — Immutable Cryptographic Execution Receipts.
 * Proves exactly which agent ran, which registered tools executed, under what
 * authority (system vs HITL approval), and signs the record with HMAC-SHA256
 * using ROUTER_SECRET so receipts cannot be forged or altered after the fact.
 */

import { createHash, createHmac } from "node:crypto";

export interface ToolExecutionTrace {
  tool: string;
  department?: "BUILD" | "DESIGN" | "GROW" | "MAKE" | "RUN" | "CORE";
  durationMs: number;
  status: "ok" | "refused" | "error";
}

export interface ReceiptInput {
  runId: string;
  tenantId: string;
  agentId: string;
  tools: ToolExecutionTrace[];
  humanApprovedBy?: string | null;
  costMad: number;
  timestampIso?: string;
}

export interface SignedExecutionReceipt {
  receiptId: string;
  runId: string;
  tenantId: string;
  agentId: string;
  tools: ToolExecutionTrace[];
  humanApprovedBy: string | null;
  costMad: number;
  timestampIso: string;
  payloadSha256: string;
  hmacSignature: string;
}

function canonicalize(input: Omit<SignedExecutionReceipt, "receiptId" | "payloadSha256" | "hmacSignature">): string {
  return JSON.stringify({
    runId: input.runId,
    tenantId: input.tenantId,
    agentId: input.agentId,
    tools: input.tools.map((t) => ({
      tool: t.tool,
      department: t.department ?? "CORE",
      durationMs: t.durationMs,
      status: t.status,
    })),
    humanApprovedBy: input.humanApprovedBy,
    costMad: Number(input.costMad.toFixed(4)),
    timestampIso: input.timestampIso,
  });
}

export function issueExecutionReceipt(
  input: ReceiptInput,
  secret: string = process.env.ROUTER_SECRET || "luxora-dev-fallback-secret"
): SignedExecutionReceipt {
  if (!input.runId || !input.tenantId || !input.agentId) {
    throw new Error("RECEIPT_INVALID_INPUT: runId, tenantId, and agentId are mandatory.");
  }

  const normalized = {
    runId: input.runId,
    tenantId: input.tenantId,
    agentId: input.agentId,
    tools: input.tools,
    humanApprovedBy: input.humanApprovedBy ?? null,
    costMad: Number(input.costMad.toFixed(4)),
    timestampIso: input.timestampIso ?? new Date().toISOString(),
  };

  const canonical = canonicalize(normalized);
  const payloadSha256 = createHash("sha256").update(canonical, "utf8").digest("hex");
  const hmacSignature = createHmac("sha256", secret).update(payloadSha256, "utf8").digest("hex");
  const receiptId = `rcpt_${payloadSha256.slice(0, 16)}`;

  return {
    receiptId,
    ...normalized,
    payloadSha256,
    hmacSignature,
  };
}

export function verifyExecutionReceipt(
  receipt: SignedExecutionReceipt,
  secret: string = process.env.ROUTER_SECRET || "luxora-dev-fallback-secret"
): boolean {
  const canonical = canonicalize({
    runId: receipt.runId,
    tenantId: receipt.tenantId,
    agentId: receipt.agentId,
    tools: receipt.tools,
    humanApprovedBy: receipt.humanApprovedBy,
    costMad: receipt.costMad,
    timestampIso: receipt.timestampIso,
  });

  const expectedSha = createHash("sha256").update(canonical, "utf8").digest("hex");
  if (expectedSha !== receipt.payloadSha256) return false;

  const expectedHmac = createHmac("sha256", secret).update(expectedSha, "utf8").digest("hex");
  return expectedHmac === receipt.hmacSignature;
}
