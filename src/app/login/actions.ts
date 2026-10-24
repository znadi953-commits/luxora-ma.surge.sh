"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { GATE_COOKIE, GATE_COOKIE_OPTIONS, gatePassword, gateToken, sameText } from "@/gate";

export async function signIn(form: FormData) {
  const password = gatePassword();
  if (!password) redirect("/");
  const given = String(form.get("password") ?? "").trim();
  const expected = await gateToken(password);
  if (!sameText(await gateToken(given), expected)) {
    /* A short pause makes guessing slow without bothering a typo. */
    await new Promise((resolve) => setTimeout(resolve, 800));
    redirect("/login?error=1");
  }
  (await cookies()).set(GATE_COOKIE, expected, GATE_COOKIE_OPTIONS);
  redirect("/");
}
