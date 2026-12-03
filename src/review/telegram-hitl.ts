/**
 * src/review/telegram-hitl.ts
 * Deloitte 2026 "Agent Supervisors" — Mobile 1-Click Human-in-the-Loop (HITL).
 * Connects Luxora's `approve:1` graph checkpoint directly to Telegram inline buttons
 * using TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, and TELEGRAM_WEBHOOK_SECRET
 * (already configured in Luxora Studio's Vercel environment variables!).
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export interface HitlApprovalRequest {
  approvalId: string;
  runId: string;
  tenantId: string;
  agentId: string;
  proposedAction: string;
  estimatedCostMad?: number;
}

export interface TelegramInlineKeyboard {
  inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
}

export function signHitlCallbackToken(
  approvalId: string,
  decision: "approve" | "reject",
  secret: string = process.env.TELEGRAM_WEBHOOK_SECRET || process.env.ROUTER_SECRET || "luxora-hitl-dev"
): string {
  const mac = createHmac("sha256", secret)
    .update(`${approvalId}:${decision}`, "utf8")
    .digest("hex")
    .slice(0, 16);
  return `hitl:${approvalId}:${decision}:${mac}`;
}

export function verifyHitlCallbackToken(
  callbackData: string,
  secret: string = process.env.TELEGRAM_WEBHOOK_SECRET || process.env.ROUTER_SECRET || "luxora-hitl-dev"
): { valid: boolean; approvalId?: string; decision?: "approve" | "reject" } {
  const parts = callbackData.split(":");
  if (parts.length !== 4 || parts[0] !== "hitl") return { valid: false };
  const [, approvalId, decision, mac] = parts;
  if (decision !== "approve" && decision !== "reject") return { valid: false };

  const expected = createHmac("sha256", secret)
    .update(`${approvalId}:${decision}`, "utf8")
    .digest("hex")
    .slice(0, 16);

  const a = Buffer.from(mac, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { valid: false };
  }

  return { valid: true, approvalId, decision };
}

export function buildTelegramApprovalPayload(
  req: HitlApprovalRequest,
  chatId: string = process.env.TELEGRAM_CHAT_ID || "",
  secret?: string
): {
  chat_id: string;
  text: string;
  parse_mode: "HTML";
  reply_markup: TelegramInlineKeyboard;
} {
  const costLine =
    req.estimatedCostMad !== undefined ? `\n💰 التكلفة المقدرة: <b>${req.estimatedCostMad.toFixed(2)} MAD</b>` : "";

  const text =
    `🛡️ <b>Luxora HITL — طلب موافقة بشرية</b>\n\n` +
    `🤖 الوكيل: <code>${req.agentId}</code>\n` +
    `🏢 الحساب: <code>${req.tenantId}</code>\n` +
    `🆔 المهمة: <code>${req.runId}</code>${costLine}\n\n` +
    `📌 <b>العملية المقترحة:</b>\n${req.proposedAction}\n\n` +
    `<i>الگراف متوقف فـ approve:1 وكيتسنى القرار ديالك:</i>`;

  return {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "✅ موافق — نفّذ دابا",
            callback_data: signHitlCallbackToken(req.approvalId, "approve", secret),
          },
          {
            text: "❌ رفض وإلغاء",
            callback_data: signHitlCallbackToken(req.approvalId, "reject", secret),
          },
        ],
      ],
    },
  };
}

export async function dispatchTelegramHitlApproval(
  req: HitlApprovalRequest,
  options: { botToken?: string; chatId?: string; secret?: string } = {}
): Promise<{ sent: boolean; error?: string }> {
  const botToken = options.botToken ?? process.env.TELEGRAM_BOT_TOKEN;
  const chatId = options.chatId ?? process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    return { sent: false, error: "MISSING_TELEGRAM_CREDENTIALS" };
  }

  const payload = buildTelegramApprovalPayload(req, chatId, options.secret);
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    return { sent: false, error: `TELEGRAM_HTTP_${res.status}` };
  }
  return { sent: true };
}
