"use client";

import { useState } from "react";
import Link from "next/link";

/* /reset-owner?t=... — le propriétaire choisit son nouveau mot de passe.
   Le jeton du lien n'est jamais affiché ni journalisé côté client au-delà
   de l'appel unique ; la page ne stocke rien. */
export default function ResetOwnerPage() {
  const [email, setEmail] = useState("[PII_EMAIL_ADDRESS]");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setState("error"); setMessage("8 caractères minimum."); return; }
    if (password !== confirm) { setState("error"); setMessage("Les deux mots de passe ne correspondent pas."); return; }
    const token = new URLSearchParams(window.location.search).get("t") ?? "";
    setState("busy");
    try {
      const res = await fetch("/api/auth/owner-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setState("error"); setMessage(data.error ?? "Lien invalide ou expiré."); return; }
      setState("done");
    } catch {
      setState("error"); setMessage("Pas de réponse du serveur — réessayez.");
    }
  }

  return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b0d12", color: "#eef1f6", fontFamily: "system-ui, sans-serif", padding: 16 }}>
      <section style={{ width: "min(420px, 94vw)", background: "#12151d", border: "1px solid #262b36", borderRadius: 18, padding: 24 }}>
        <h1 style={{ fontSize: 22, margin: "0 0 6px" }}>🔑 Nouveau mot de passe</h1>
        <p style={{ color: "#9aa3b2", lineHeight: 1.7, margin: "0 0 16px" }}>Compte propriétaire — choisissez un mot de passe nouveau (8+ caractères). Toutes les autres sessions seront déconnectées.</p>
        {state === "done" ? (
          <div>
            <p style={{ color: "#8fd0a0", lineHeight: 1.7 }}>✅ Mot de passe changé. Connectez-vous avec le nouveau mot de passe — votre compte est administrateur, vous pourrez finir la configuration Google dans /admin.</p>
            <Link href="/login" style={{ color: "#8fb7ff", fontWeight: 700 }}>Aller à la connexion →</Link>
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail du compte" autoComplete="email" style={{ minHeight: 50, borderRadius: 12, border: "1px solid #2e3542", background: "#0f1219", color: "#eef1f6", padding: "0 14px", fontSize: 16 }} />
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Nouveau mot de passe" autoComplete="new-password" style={{ minHeight: 50, borderRadius: 12, border: "1px solid #2e3542", background: "#0f1219", color: "#eef1f6", padding: "0 14px", fontSize: 16 }} />
            <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirmez le mot de passe" autoComplete="new-password" style={{ minHeight: 50, borderRadius: 12, border: "1px solid #2e3542", background: "#0f1219", color: "#eef1f6", padding: "0 14px", fontSize: 16 }} />
            {state === "error" && <p style={{ color: "#f0b4b4", margin: 0 }}>{message}</p>}
            <button type="submit" disabled={state === "busy"} style={{ minHeight: 52, borderRadius: 12, border: 0, background: "#2f6fed", color: "#fff", fontSize: 16, fontWeight: 800, cursor: "pointer" }}>{state === "busy" ? "…" : "Changer le mot de passe"}</button>
          </form>
        )}
      </section>
    </main>
  );
}
