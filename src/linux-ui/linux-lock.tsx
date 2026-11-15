"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import type { Me } from "@/app-shell/session-store";

/* The door on /linux.
 *
 * T118, verbatim: «had page khasha tban ghir admin mol sit matbanch client ok dir lhaha chi admn mod
 * pass» — this page must be visible to the owner only, not to a client, and it must have an admin
 * password on it.
 *
 * So the page is not hidden behind a client-side curtain that a person can peel off: the SERVER
 * decides (src/app/linux/page.tsx). A visitor who is not the admin never receives the catalogue —
 * they receive this door, which is honest about what is behind it and gives the owner two ways in:
 *
 *   1. sign in with the owner account (if that account is already an admin), or
 *   2. sign in as any account and type the site's ADMIN PASSWORD — the same password that makes an
 *      account the admin everywhere else on this site (APP_PASSWORD on the server, /api/admin/claim).
 *
 * Both paths end in a full page reload, so the server re-decides with the new cookie. There is no
 * state kept here that could be edited to let somebody through.
 */

type Step = "signin" | "claim";

export function LinuxLock({ me }: { me: Me | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(me ? "claim" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [claim, setClaim] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; user?: { role?: string } };
      if (!response.ok) {
        setError(data.error ?? `Sign-in failed (${response.status}).`);
        setBusy(false);
        return;
      }
      if (data.user?.role === "admin") {
        router.refresh();
        router.replace("/linux");
        return;
      }
      /* signed in, but not the owner yet: the second field appears with the account's own name on it */
      setStep("claim");
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
    setBusy(false);
  };

  const claimAdmin = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: claim }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "That is not the admin password.");
        setBusy(false);
        return;
      }
      window.location.assign("/linux");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setBusy(false);
    }
  };

  return (
    <main className="lh lh-lock">
      <div className="lh-lock-bg" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/linux/holo-zin.webp" alt="" width={768} height={1376} />
        <div className="lh-lock-scan" />
      </div>

      <section className="lh-lock-card">
        <div className="lh-lock-top">
          <span className="lh-lock-badge">OWNER ONLY</span>
          <span className="lh-lock-dot" aria-hidden="true" />
          <span className="lh-lock-kicker">ZIN · KALI ARSENAL</span>
        </div>

        <h1>
          HOLO ZIN <span>does not speak to everyone</span>
        </h1>
        <p className="lh-lock-lede">
          This page belongs to the <strong>site owner</strong>: the Kali arsenal, the apt line for every
          menu, and the voices. It is not shown to clients. If you are the owner, come in from here —
          with your account or with the admin password.
        </p>

        {step === "signin" ? (
          <form className="lh-lock-form" onSubmit={signIn}>
            <label htmlFor="lk-email">E-mail</label>
            <input
              id="lk-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@…"
              required
            />
            <label htmlFor="lk-pass">Password</label>
            <input
              id="lk-pass"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
            />
            <button type="submit" className="lh-btn lh-btn-hot lh-lock-go" disabled={busy}>
              {busy ? "…" : "SIGN IN"}
            </button>
          </form>
        ) : (
          <form className="lh-lock-form" onSubmit={claimAdmin}>
            <p className="lh-lock-who">
              Signed in as <strong>{me?.email || email || "this account"}</strong> — this account is not
              the owner yet.
            </p>
            <label htmlFor="lk-claim">Admin password</label>
            <input
              id="lk-claim"
              type="password"
              autoComplete="off"
              value={claim}
              onChange={(event) => setClaim(event.target.value)}
              placeholder="the admin password"
              required
            />
            <button type="submit" className="lh-btn lh-btn-hot lh-lock-go" disabled={busy}>
              {busy ? "…" : "OPEN THE DOOR"}
            </button>
            <p className="lh-lock-note">
              This is the owner password (the «ADMIN_PASS» on the server — write-only, not even the
              code can read it). Once you enter it, your account becomes admin and the page opens.
              8 attempts an hour.
            </p>
          </form>
        )}

        {error ? <p className="lh-lock-error">{error}</p> : null}

        <div className="lh-lock-foot">
          <Link href="/home">← the desk</Link>
          <Link href="/support">call a human</Link>
          <Link href="/tools">the public toolbox</Link>
        </div>
      </section>
    </main>
  );
}
