import { NextRequest, NextResponse } from "next/server";
import { verifyHitlCallbackToken } from "../../../../review/telegram-hitl";
import { issueExecutionReceipt } from "../../../../obs/receipt";

export async function POST(req: NextRequest) {
  try {
    const update = (await req.json()) as {
      callback_query?: {
        id: string;
        from?: { username?: string; id?: number };
        data?: string;
      };
    };

    const callbackData = update?.callback_query?.data;
    if (!callbackData) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const check = verifyHitlCallbackToken(callbackData);
    if (!check.valid || !check.approvalId || !check.decision) {
      return NextResponse.json(
        { ok: false, error: "INVALID_HITL_SIGNATURE" },
        { status: 403 }
      );
    }

    const supervisor =
      update.callback_query?.from?.username ||
      String(update.callback_query?.from?.id || "telegram_supervisor");

    const receipt = issueExecutionReceipt({
      runId: `hitl_${check.approvalId}`,
      tenantId: "luxora_studio",
      agentId: "telegram-hitl-gate",
      tools: [
        {
          tool: `hitl_${check.decision}`,
          department: "RUN",
          durationMs: 1,
          status: check.decision === "approve" ? "ok" : "refused",
        },
      ],
      humanApprovedBy: supervisor,
      costMad: 0,
    });

    return NextResponse.json({
      ok: true,
      approvalId: check.approvalId,
      decision: check.decision,
      decidedBy: supervisor,
      receipt,
    });
  } catch {
    return NextResponse.json({ ok: false, error: "MALFORMED_WEBHOOK" }, { status: 400 });
  }
}
