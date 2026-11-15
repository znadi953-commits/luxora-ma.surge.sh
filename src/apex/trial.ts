/* Three questions, then an account.
 *
 * The Face is the front door of the site now, and a front door that answers "Sign in first" is not a
 * front door. But a model call is not free: every answer costs a provider and a wait. So a visitor
 * without an account gets the trial T66 already promised — three questions, counted on their own
 * browser, in a cookie they cannot quietly edit because it is signed — and then the face asks them to
 * make an account, in Darija, with the reason.
 *
 * No database, no IP stored, nothing of anyone's kept: the counter is the cookie and nothing else.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export const TRIAL_COOKIE = "zin_face_trial";
/** T66: the trial is three questions. Written once, here. */
export const TRIAL_QUESTIONS = 3;
const TRIAL_DAYS = 1;

/** The secret that signs the counter. A trial counter is not a credential, but a counter anyone can
 *  reset with the dev tools is not a counter either, so it is signed with whatever this deployment
 *  has. */
function secret(): string {
  return process.env.AUTH_SECRET ?? process.env.ROUTER_SECRET ?? "zin-face-trial-v1";
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("hex").slice(0, 32);
}

export type Trial = {
  /** how many questions are left, counting this one */
  left: number;
  /** true when this visitor has none left */
  spent: boolean;
  /** headers to send back: the counter, decremented, or the same one when it is spent */
  headers: Record<string, string>;
};

function seal(left: number): string {
  const value = String(left);
  return `${value}.${sign(value)}`;
}

/** The trial as it stands, and the headers that carry it forward. */
export function readTrial(request: Request): Trial {
  const cookie = request.headers.get("cookie") ?? "";
  const raw = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${TRIAL_COOKIE}=`))
    ?.slice(TRIAL_COOKIE.length + 1);

  let left = TRIAL_QUESTIONS;
  if (raw) {
    const [value, mac] = decodeURIComponent(raw).split(".");
    if (value && mac && /^\d+$/.test(value)) {
      const expected = sign(value);
      /* a tampered counter falls back to the full trial rather than to an error: the person is
         probably not attacking anything, they cleared a cookie */
      if (mac.length === expected.length && timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) {
        left = Math.max(0, Math.min(TRIAL_QUESTIONS, Number(value)));
      }
    }
  }

  if (left <= 0) {
    return { left: 0, spent: true, headers: { "set-cookie": cookie2(0) } };
  }
  return { left, spent: false, headers: { "set-cookie": cookie2(left - 1) } };
}

function cookie2(left: number): string {
  return `${TRIAL_COOKIE}=${seal(left)}; Path=/; Max-Age=${TRIAL_DAYS * 86_400}; HttpOnly; SameSite=Lax`;
}

/** The line a visitor reads when the three are gone. Darija, and it says why. */
export const SPENT_NOTE =
  "You have used the three free questions. To carry on, create a free account — 7,000 tokens to start, no card.";
