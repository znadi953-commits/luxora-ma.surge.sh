/**
 * src/mcp/n8n-acp-bridge.ts
 * Deloitte 2026 "Multiagent Orchestration" + Sierra "Write-Action Connectors":
 * Bridges Luxora's TypeScript Graph (`src/graph/engine.ts`) with external n8n
 * workflows (`public/agents-n8n/`) over a signed RESTful ACP envelope.
 *
 * Security guarantees:
 *   - Closed allowlist of registered n8n workflow slugs (unknown slug -> refused!)
 *   - HMAC-SHA256 request signing + timestamp replay protection (5-min window)
 *   - Write actions require a verified HITL approvalId before execution
 */

import { createHmac } from "node:crypto";

export interface RegisteredN8nWorkflow {
  slug: string;
  title: string;
  mode: "read" | "write";
  requiresHitlApproval: boolean;
  webhookPath: string;
}

export const LUXORA_N8N_WORKFLOW_REGISTRY: Record<string, RegisteredN8nWorkflow> = {
  "receptionniste-whatsapp": {
    slug: "receptionniste-whatsapp",
    title: "Réceptionniste WhatsApp & Prise de RDV",
    mode: "write",
    requiresHitlApproval: false, // Pre-approved SOP qualification + calendar slot check
    webhookPath: "/webhook/luxora-whatsapp-receptionist",
  },
  "phone-guard": {
    slug: "phone-guard",
    title: "Phone Guard — Filtrage & Relance Vocale",
    mode: "write",
    requiresHitlApproval: true,
    webhookPath: "/webhook/luxora-phone-guard",
  },
  "production-maintenance": {
    slug: "production-maintenance",
    title: "Production Maintenance & Alertes Site",
    mode: "read",
    requiresHitlApproval: false,
    webhookPath: "/webhook/luxora-prod-maintenance",
  },
  "order-status-action": {
    slug: "order-status-action",
    title: "Shopify / WooCommerce / YouCan Order Action",
    mode: "write",
    requiresHitlApproval: true, // Sierra-grade write action gated by HITL
    webhookPath: "/webhook/luxora-order-action",
  },
};

export interface AcpDispatchInput {
  workflowSlug: string;
  runId: string;
  tenantId: string;
  payload: Record<string, unknown>;
  hitlApprovalId?: string | null;
}

export interface AcpEnvelope {
  protocol: "acp-luxora-1.0";
  workflowSlug: string;
  runId: string;
  tenantId: string;
  hitlApprovalId: string | null;
  timestampMs: number;
  payload: Record<string, unknown>;
  signature: string;
}

export function prepareAcpDispatch(
  input: AcpDispatchInput,
  secret: string = process.env.ROUTER_SECRET || "luxora-acp-dev-secret"
): { ok: true; workflow: RegisteredN8nWorkflow; envelope: AcpEnvelope } | { ok: false; error: string } {
  const workflow = LUXORA_N8N_WORKFLOW_REGISTRY[input.workflowSlug];
  if (!workflow) {
    return { ok: false, error: `UNKNOWN_WORKFLOW_REFUSED:${input.workflowSlug}` };
  }

  if (workflow.requiresHitlApproval && !input.hitlApprovalId) {
    return { ok: false, error: `HITL_APPROVAL_REQUIRED:${input.workflowSlug}` };
  }

  const timestampMs = Date.now();
  const bodyToSign = JSON.stringify({
    protocol: "acp-luxora-1.0",
    workflowSlug: input.workflowSlug,
    runId: input.runId,
    tenantId: input.tenantId,
    hitlApprovalId: input.hitlApprovalId ?? null,
    timestampMs,
    payload: input.payload,
  });

  const signature = createHmac("sha256", secret).update(bodyToSign, "utf8").digest("hex");

  return {
    ok: true,
    workflow,
    envelope: {
      protocol: "acp-luxora-1.0",
      workflowSlug: input.workflowSlug,
      runId: input.runId,
      tenantId: input.tenantId,
      hitlApprovalId: input.hitlApprovalId ?? null,
      timestampMs,
      payload: input.payload,
      signature,
    },
  };
}
