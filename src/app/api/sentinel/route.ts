import { NextResponse } from "next/server";

import { currentUser, isAdmin } from "@/auth/current";
import { listClients, setClientActive } from "@/security/sentinel-keys";
import { listSentinel, unblockIp } from "@/security/sentinel-store";

/* /api/sentinel — للمالك فقط : لائحة الهجمات والحظر + فك حظر IP.
   ملاحظة صريحة : فك الحظر هنا يمسح سجل الـ DB ؛ حظر الذاكرة في الـ proxy
   كيسالي بوحدو في ساعة كحد أقصى. */
export const dynamic = "force-dynamic";

async function guard() {
  const user = await currentUser().catch(() => null);
  return isAdmin(user) ? user : null;
}

export async function GET() {
  if (!(await guard())) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const [board, clients] = await Promise.all([listSentinel(), listClients()]);
  return NextResponse.json({ ...board, clients });
}

export async function POST(request: Request) {
  if (!(await guard())) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { action?: string; ip?: string; id?: string; active?: boolean } | null;
  if (body?.action === "unblock" && body.ip) {
    await unblockIp(String(body.ip));
    return NextResponse.json({ ok: true });
  }
  if (body?.action === "set_client_active" && body.id) {
    await setClientActive(String(body.id), Boolean(body.active));
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
