import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { hashPassword, passwordProblem } from "@/auth/password";
import { jsonError, readJson } from "@/auth/respond";
import { allowAttempt, getUserByEmail, normalizeEmail, setPasswordHash } from "@/auth/users";
import { clientIp } from "@/auth/current";
import { dbConfigured } from "@/db";

export const runtime = "nodejs";

/* Réinitialisation propriétaire à usage unique (2026-11-20) : le lien contient
   un jeton aléatoire dont seul le SHA-256 vit dans l'env du serveur
   (OWNER_RESET_TOKEN_HASH) avec l'e-mail cible (OWNER_RESET_EMAIL).
   Le propriétaire choisit son nouveau mot de passe sur /reset-owner ;
   personne d'autre ne le voit. Le jeton est retiré de l'env juste après
   usage (déploiement de nettoyage) — fenêtre d'usage : quelques minutes. */
export async function POST(request: Request) {
  if (!dbConfigured()) return jsonError("Accounts are not set up yet (no database).", 503);
  const expectedHash = (process.env.OWNER_RESET_TOKEN_HASH ?? "").trim();
  const targetEmail = normalizeEmail(process.env.OWNER_RESET_EMAIL ?? "");
  if (!expectedHash || !targetEmail) return jsonError("Reset link not active.", 404);
  if (!(await allowAttempt(`owner-reset:${clientIp(request)}`, 6, 3600))) {
    return jsonError("Too many attempts. Ask for a new link.", 429);
  }
  const body = await readJson(request);
  const token = String(body.token ?? "");
  const password = String(body.password ?? "");
  /* L'e-mail vient du formulaire (le propriétaire tape celui de SON inscription) :
     le jeton du lien reste la preuve ; l'env ne sert que de valeur par défaut. */
  const requestedEmail = normalizeEmail(String(body.email ?? "")) || targetEmail;
  const given = createHash("sha256").update(token).digest("hex");
  const a = Buffer.from(given);
  const b = Buffer.from(expectedHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return jsonError("Invalid or expired link.", 403);
  const problem = passwordProblem(password);
  if (problem) return jsonError(problem, 400);
  const user = await getUserByEmail(requestedEmail);
  if (!user) return jsonError("Account not found.", 404);
  await setPasswordHash(user.id, await hashPassword(password));
  return NextResponse.json({ ok: true });
}
