import { requireAdmin } from "@/auth/guard";
import { hashPassword, passwordProblem } from "@/auth/password";
import { readJson } from "@/auth/respond";
import { addTokens, getUserById, ledgerFor, listUsers, publicUser, updateUserAdmin } from "@/auth/users";
import { recordPayment } from "@/billing/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Users list (search by e-mail, name or id). */
export async function GET(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (id) {
    const user = await getUserById(id);
    if (!user) return Response.json({ error: "No such user" }, { status: 404 });
    const ledger = await ledgerFor(id, 40);
    return Response.json({
      user: { ...publicUser(user), banned: user.banned, lastSeenAt: user.last_seen_at, provider: user.billing_provider },
      ledger: ledger.map((row) => ({ id: row.id, delta: Number(row.delta), balance: Number(row.balance_after), kind: row.kind, feature: row.feature, note: row.note, at: row.created_at })),
    });
  }
  const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);
  const { users, total } = await listUsers(url.searchParams.get("q") ?? "", 50, page * 50);
  return Response.json({
    total,
    users: users.map((user) => ({ ...publicUser(user), banned: user.banned, lastSeenAt: user.last_seen_at })),
  });
}

/** Admin actions on one user: add/remove tokens, make admin, ban, set a new password, sign out. */
export async function POST(request: Request) {
  const admin = await requireAdmin(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);
  const userId = String(body.userId ?? "");
  const user = await getUserById(userId);
  if (!user) return Response.json({ error: "No such user" }, { status: 404 });
  switch (body.action) {
    case "tokens": {
      const amount = Math.round(Number(body.amount));
      if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100_000_000) return Response.json({ error: "Enter a number of tokens (negative to remove)." }, { status: 400 });
      const note = String(body.note ?? "").trim().slice(0, 120) || (amount > 0 ? "Gift from the team" : "Adjusted by the team");
      const balance = await addTokens(user.id, amount, amount > 0 ? "gift" : "adjust", note);
      if (amount > 0 && body.paid === true) {
        await recordPayment({ id: `admin:${Date.now()}:${user.id}`, userId: user.id, provider: "admin", kind: "gift", product: "manual", amountCents: Math.round(Number(body.cents) || 0), currency: "USD", tokens: amount, status: "paid" });
      }
      return Response.json({ ok: true, balance });
    }
    case "role":
      if (user.id === admin.id && body.role !== "admin") return Response.json({ error: "You cannot remove your own admin role." }, { status: 400 });
      await updateUserAdmin(user.id, { role: body.role === "admin" ? "admin" : "user" });
      return Response.json({ ok: true });
    case "ban":
      if (user.id === admin.id) return Response.json({ error: "You cannot ban yourself." }, { status: 400 });
      await updateUserAdmin(user.id, { banned: body.banned === true });
      return Response.json({ ok: true });
    case "password": {
      const password = String(body.password ?? "");
      const problem = passwordProblem(password);
      if (problem) return Response.json({ error: problem }, { status: 400 });
      await updateUserAdmin(user.id, { passwordHash: await hashPassword(password) });
      return Response.json({ ok: true });
    }
    case "signout":
      await updateUserAdmin(user.id, { signOut: true });
      return Response.json({ ok: true });
    default:
      return Response.json({ error: "Unknown action" }, { status: 400 });
  }
}
