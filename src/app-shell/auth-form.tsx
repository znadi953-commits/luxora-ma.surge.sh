"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Icons, ZinLogo } from "./icons";

/* Sign in / create account. After success the browser goes to ?next= (only same-site paths)
   or the dashboard. */

function safeNext(): string {
  if (typeof window === "undefined") return "/home";
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") && !next.startsWith("/signup") ? next : "/home";
}

export function AuthForm({ mode, bonus }: { mode: "login" | "signup"; bonus: number }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [terms, setTerms] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (mode === "signup" && !terms) {
      setError("Please accept the Terms and Privacy Policy.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "signup" ? { email, password, name, terms } : { email, password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; notice?: string };
      if (!response.ok) {
        setError(data.error ?? `Something went wrong (${response.status}).`);
        setBusy(false);
        return;
      }
      if (data.notice) sessionStorage.setItem("zin-notice", data.notice);
      if (mode === "signup") sessionStorage.setItem("zin-welcome", "1");
      window.location.href = safeNext();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <div className="zn-auth">
      <div className="zn-auth-main">
        <ZinLogo href="/" />
        <form className="zn-auth-form" onSubmit={submit} noValidate>
          <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p>{mode === "login" ? "Sign in to continue to Zin." : `Free forever to start — ${bonus.toLocaleString("en-US")} tokens on us.`}</p>
          {mode === "signup" ? (
            <label className="zn-label">
              Name
              <input className="zn-input" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder="Your name" maxLength={80} />
            </label>
          ) : null}
          <label className="zn-label">
            E-mail
            <input className="zn-input" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" inputMode="email" />
          </label>
          <label className="zn-label">
            Password
            <span className="zn-pass">
              <input
                className="zn-input"
                type={show ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              />
              <button type="button" onClick={() => setShow((value) => !value)} aria-label={show ? "Hide password" : "Show password"}>
                {show ? "Hide" : "Show"}
              </button>
            </span>
          </label>
          {mode === "signup" ? (
            <label className="zn-check-row">
              <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
              <span>
                I agree to the <Link href="/terms" target="_blank">Terms</Link> and <Link href="/privacy" target="_blank">Privacy Policy</Link>.
              </span>
            </label>
          ) : null}
          {error ? <div className="zn-error" role="alert">{error}</div> : null}
          <button type="submit" className="zn-btn zn-btn-primary zn-btn-lg" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : `Create account — get ${bonus.toLocaleString("en-US")} tokens`}
          </button>
          {mode === "login" ? (
            <p className="zn-faint" style={{ fontSize: 13, margin: 0, textAlign: "center" }}>
              Forgot your password?{" "}
              <Link href="/support" style={{ color: "var(--accent)" }}>
                We reset it for you
              </Link>{" "}
              — no e-mail needed.
            </p>
          ) : null}
          <div className="zn-auth-switch">
            {mode === "login" ? (
              <>
                New to Zin? <Link href="/signup">Create a free account</Link>
              </>
            ) : (
              <>
                Already have an account? <Link href="/login">Sign in</Link>
              </>
            )}
          </div>
        </form>
      </div>
      <aside className="zn-auth-side">
        <h2>Your AI team, ready when you are.</h2>
        <p>An agent that does the work, a chat that sees pictures, websites, images, video, voice and leads — in one place.</p>
        <div className="zn-auth-perks">
          {["Build a website from a screenshot", "Create images, videos and voice-overs", "Find clients with phones and e-mails", "Plan and write your Instagram"].map((perk) => (
            <div key={perk}>
              <span className="zn-check">
                <Icons.check />
              </span>
              {perk}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
