import { NextResponse } from "next/server";
import { TIER1_TENANTS } from "@/tier1/presets";
import { evaluateTenantSOP } from "@/sop/tenant-manifest";
import { checkAgentBudget, estimateRunCostMad, LUXORA_PLAN_QUOTAS, type LuxoraPlanTier } from "@/finops/budget-guard";
import { LUXORA_N8N_WORKFLOW_REGISTRY, prepareAcpDispatch } from "@/mcp/n8n-acp-bridge";
import { buildTelegramApprovalPayload, verifyHitlCallbackToken } from "@/review/telegram-hitl";
import { issueExecutionReceipt, verifyExecutionReceipt } from "@/obs/receipt";
import { cosineSimilarity, deterministicEmbed768 } from "@/rag/neural-embedder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: {
    tenantId?: string;
    message?: string;
    tier?: LuxoraPlanTier;
    spentThisMonthMad?: number;
    toolCalls?: number;
    workflowSlug?: string;
    withHitl?: boolean;
  } = {};

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const tenantId = body.tenantId && TIER1_TENANTS[body.tenantId] ? body.tenantId : "casa_dental";
  const manifest = TIER1_TENANTS[tenantId];
  const message = (body.message ?? "Salam bghit n3raf taman blanchiment?").slice(0, 600);
  const tier: LuxoraPlanTier = body.tier && body.tier in LUXORA_PLAN_QUOTAS ? body.tier : "starter";
  const spentThisMonthMad = Math.max(0, Math.min(5000, Number(body.spentThisMonthMad ?? 12.4)));
  const toolCalls = Math.max(1, Math.min(30, Math.floor(Number(body.toolCalls ?? 3))));
  const workflowSlug = body.workflowSlug ?? "receptionniste-whatsapp";
  const withHitl = Boolean(body.withHitl);

  const sopDecision = evaluateTenantSOP(manifest, message);
  const runCostMad = estimateRunCostMad("gemini-2.5-flash", 1800, 950);
  const budgetVerdict = checkAgentBudget({
    tier,
    spentThisMonthMad,
    currentRunSpentMad: runCostMad,
    currentRunToolCalls: toolCalls,
  });

  const approvalId = `appr_${tenantId}_01`;
  const tgMessage = buildTelegramApprovalPayload(
    {
      approvalId,
      runId: `run_${tenantId}_demo`,
      tenantId,
      agentId: "lead-catcher",
      proposedAction: `Exécuter workflow n8n '${workflowSlug}' (${manifest.businessName})`,
      estimatedCostMad: runCostMad,
    },
    "demo_owner_chat",
    "luxora-demo-preview-secret",
  );
  const approveCallbackData = tgMessage.reply_markup.inline_keyboard[0][0].callback_data;
  const tgVerification = verifyHitlCallbackToken(approveCallbackData, "luxora-demo-preview-secret");

  const acpDispatch = prepareAcpDispatch(
    {
      workflowSlug,
      runId: `run_${tenantId}_demo`,
      tenantId,
      payload: { channel: "whatsapp", sopAction: sopDecision.action },
      hitlApprovalId: withHitl ? approvalId : undefined,
    },
    "luxora-demo-acp-secret",
  );

  const receipt = issueExecutionReceipt(
    {
      runId: `run_${tenantId}_demo`,
      tenantId,
      agentId: "lead-catcher",
      tools: [
        { tool: "sop_catalog_lookup", department: "GROW", durationMs: 2, status: "ok" },
        { tool: `acp:${workflowSlug}`, department: "RUN", durationMs: 5, status: acpDispatch.ok ? "ok" : "refused" },
      ],
      humanApprovedBy: withHitl ? "telegram_supervisor" : null,
      costMad: runCostMad,
    },
    "luxora-demo-receipt-secret",
  );
  const receiptVerified = verifyExecutionReceipt(receipt, "luxora-demo-receipt-secret");

  const queryVec = deterministicEmbed768(message);
  const rankedOffers = manifest.offers
    .map((offer) => {
      const docVec = deterministicEmbed768(`${offer.name} ${offer.keywords.join(" ")} ${offer.priceMad} MAD`);
      return {
        id: offer.id,
        name: offer.name,
        priceMad: offer.priceMad,
        similarity: Number(cosineSimilarity(queryVec.vector, docVec.vector).toFixed(4)),
      };
    })
    .sort((a, b) => b.similarity - a.similarity);

  return NextResponse.json({
    ok: true,
    tenant: { id: manifest.tenantId, name: manifest.businessName, escalationContact: manifest.escalationContact },
    sop: sopDecision,
    finops: {
      tier,
      limits: LUXORA_PLAN_QUOTAS[tier],
      runCostMad,
      spentThisMonthMad,
      toolCalls,
      verdict: budgetVerdict,
    },
    acp: {
      workflowsAvailable: Object.keys(LUXORA_N8N_WORKFLOW_REGISTRY),
      selectedWorkflow: workflowSlug,
      withHitl,
      result: acpDispatch.ok
        ? {
            ok: true,
            endpointPath: acpDispatch.workflow.webhookPath,
            signaturePreview: `${acpDispatch.envelope.signature.slice(0, 26)}…`,
          }
        : acpDispatch,
    },
    telegramHitl: {
      approvalId,
      previewText: tgMessage.text,
      callbackTokenPreview: `${approveCallbackData.slice(0, 32)}…`,
      constantTimeVerified: tgVerification.valid,
    },
    receipt: {
      ...receipt,
      signatureVerified: receiptVerified,
    },
    rag768: {
      dimensions: queryVec.dimensions,
      provider: queryVec.provider,
      rankedOffers,
    },
  });
}
