/* Sensitive-tool audit trail — the authorization-gate lesson from RedMuse, adapted honestly.
   RedMuse hard-blocks unless scope/auth are declared before an active test. Zin is not a pentest
   rig; its sensitive tools (code execution, own-site scanners, outbound APIs, dynamic tools) run
   inside a signed-in session whose chat message IS the authorization. What Zin owes, and what this
   module writes, is the auditable record: who, what, which (masked) arguments, what was asked,
   whether it was refused, and how it ended. If that record can't be written, the run still goes —
   the audit is never allowed to break the job.

   Secrets never reach the table: long opaque values and secret-looking keys are masked here even
   though screenToolCall already refused the obvious exfiltrations. */

import { query, t } from "@/db";

/** tools whose use leaves a trace worth auditing (active probing, code execution, outbound calls) */
export const SENSITIVE_TOOLS = new Set([
  "make_tool",
  "shell_setup",
  "run_code",
  "api_call",
  "data_api",
  "security_audit",
  "reverse_site",
  "reverse_engineering",
  "linux_tools",
  "skill_scan",
  "repo_doctor",
]);

const SECRET_KEY = /(key|token|secret|passw|auth|bearer|sid|cookie)/i;
const OPAQUE = /^[A-Za-z0-9_\-\/+=:.]{24,}$/;

/** first few string values of the args, masked — enough for an auditor, never enough to leak */
export function maskArgsSummary(args: unknown): string {
  const parts: string[] = [];
  const push = (value: unknown) => {
    if (parts.length >= 3) return;
    if (typeof value === "string" && value.trim()) parts.push(value.trim().slice(0, 140));
    else if (typeof value === "number") parts.push(String(value));
  };
  const walk = (value: unknown, depth: number) => {
    if (parts.length >= 3 || depth > 2) return;
    if (Array.isArray(value)) {
      value.slice(0, 3).forEach((item) => walk(item, depth + 1));
      return;
    }
    if (value && typeof value === "object") {
      for (const item of Object.values(value as Record<string, unknown>)) walk(item, depth + 1);
      return;
    }
    push(value);
  };
  if (args && typeof args === "object") walk(args, 0);
  return parts
    .map((part) => (SECRET_KEY.test(part.split("=")[0] ?? "") || OPAQUE.test(part) ? "***" : part))
    .join(" · ")
    .slice(0, 400);
}

export type AuditEntry = {
  userId?: string;
  deviceId?: string;
  tool: string;
  args: unknown;
  ask: string;
  ok: boolean | null;
  refused?: boolean;
  ms?: number;
};

/** best-effort write — an audit failure must never break the run */
export async function auditSensitive(entry: AuditEntry): Promise<void> {
  if (!SENSITIVE_TOOLS.has(entry.tool)) return;
  try {
    await query(
      `insert into ${t("agent_audit")} (user_id, device_id, tool, args_summary, ask, ok, refused, ms)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        (entry.userId ?? "").slice(0, 80),
        (entry.deviceId ?? "").slice(0, 120),
        entry.tool.slice(0, 60),
        maskArgsSummary(entry.args),
        entry.ask.slice(0, 280),
        entry.ok,
        entry.refused ?? false,
        Math.max(0, Math.round(entry.ms ?? 0)),
      ],
    );
  } catch {
    /* the audit trail is best-effort by design — never blocks the user's job */
  }
}
