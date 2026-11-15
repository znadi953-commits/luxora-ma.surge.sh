"use client";

import { useState, type FormEvent } from "react";

import { useSession } from "./session-store";

export function AccountClient() {
  const { me } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const change = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, next }) }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(false);
    if (response?.ok) {
      setCurrent("");
      setNext("");
      setMessage({ ok: true, text: "Password changed. Other devices were signed out." });
    } else setMessage({ ok: false, text: data?.error ?? "Could not change the password." });
  };

  return (
    <main className="zn-page zn-page-narrow">
      <h1 className="zn-h1">Account</h1>
      <p className="zn-sub">Your profile and security.</p>
      <div className="zn-stack">
        <div className="zn-card zn-stack">
          <h2 className="zn-h2" style={{ margin: 0 }}>
            Profile
          </h2>
          <div className="zn-grid-2">
            <label className="zn-label">
              Name
              <input className="zn-input" value={me?.name ?? ""} readOnly />
            </label>
            <label className="zn-label">
              E-mail
              <input className="zn-input" value={me?.email ?? ""} readOnly />
            </label>
          </div>
          <div className="zn-faint" style={{ fontSize: 13 }}>
            Member since {me ? new Date(me.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "—"} · {me?.role === "admin" ? "Admin" : me?.plan === "free" ? "Free plan" : `${me?.plan} plan`}
          </div>
        </div>
        <form className="zn-card zn-stack" onSubmit={change}>
          <h2 className="zn-h2" style={{ margin: 0 }}>
            Change password
          </h2>
          <label className="zn-label">
            Current password
            <input className="zn-input" type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" required />
          </label>
          <label className="zn-label">
            New password
            <input className="zn-input" type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" minLength={8} required placeholder="At least 8 characters" />
          </label>
          {message ? <div className={message.ok ? "zn-success" : "zn-error"}>{message.text}</div> : null}
          <div>
            <button type="submit" className="zn-btn zn-btn-primary" disabled={busy || !current || next.length < 8}>
              {busy ? "Saving…" : "Change password"}
            </button>
          </div>
        </form>
        <div className="zn-card zn-row" style={{ justifyContent: "space-between" }}>
          <div>
            <strong>Sign out</strong>
            <div className="zn-faint" style={{ fontSize: 13 }}>
              Sign out of Zin on this device.
            </div>
          </div>
          <button
            type="button"
            className="zn-btn zn-btn-danger"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
              window.location.href = "/";
            }}
          >
            Sign out
          </button>
        </div>
      </div>
    </main>
  );
}
