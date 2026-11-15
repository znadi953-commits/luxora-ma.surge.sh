"use client";

/* Which Arabic the studio answers in, kept where both the agent and the voice can see it.
 *
 * The browser is the right place for this: it is a preference about how you want to be spoken to, not
 * an account fact, and the voice route is a plain <audio src> that cannot send a JSON body. So it is
 * stored twice — localStorage for the app, and a cookie (`zin_register`) that rides along with every
 * /api/voice/say request, which is what makes "listen to this answer" come back in the right Arabic
 * for the right person without a second round trip.
 *
 * Default: fusha (src/agent/register.ts), because that is what the owner asked for.
 */

import { DEFAULT_REGISTER, type Register } from "@/agent/register";

export const REGISTER_KEY = "zin.register";
export const REGISTER_COOKIE = "zin_register";

export function readRegisterChoice(): Register {
  if (typeof window === "undefined") return DEFAULT_REGISTER;
  try {
    const stored = window.localStorage.getItem(REGISTER_KEY);
    if (stored === "darija" || stored === "fusha") return stored;
  } catch {
    /* private mode: the cookie below is still the source of truth */
  }
  const cookie = document.cookie.split(";").find((part) => part.trim().startsWith(`${REGISTER_COOKIE}=`));
  const value = cookie?.split("=")[1]?.trim();
  return value === "darija" || value === "fusha" ? value : DEFAULT_REGISTER;
}

export function saveRegisterChoice(register: Register): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REGISTER_KEY, register);
  } catch {
    /* ignore */
  }
  /* a year, lax, on the whole site: the voice route reads it, and so does /api/agent when the body
     does not carry a register (a script, a bookmark, an old client) */
  document.cookie = `${REGISTER_COOKIE}=${register}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}
