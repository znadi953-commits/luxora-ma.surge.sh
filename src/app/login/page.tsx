import type { Metadata } from "next";

import { signIn } from "./actions";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

const field = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  borderRadius: 10,
  border: "1px solid #34343a",
  background: "#0f0f12",
  color: "#f4f4f5",
  fontSize: 16,
  outline: "none",
} as const;

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        color: "#f4f4f5",
      }}
    >
      <form
        action={signIn}
        style={{
          width: "min(360px, 100%)",
          display: "grid",
          gap: 14,
          padding: 28,
          borderRadius: 18,
          background: "#16161a",
          border: "1px solid #2a2a30",
          boxShadow: "0 20px 60px rgba(0,0,0,.45)",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 21, fontWeight: 650, letterSpacing: "-0.01em" }}>OpenHiggsfield</h1>
        <p style={{ margin: 0, color: "#a1a1aa", fontSize: 14, lineHeight: 1.5 }}>
          Enter the password to open the studio.
        </p>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Password"
          required
          autoFocus
          style={field}
        />
        {error ? (
          <p role="alert" style={{ margin: 0, color: "#f87171", fontSize: 13 }}>
            Wrong password — try again.
          </p>
        ) : null}
        <button
          type="submit"
          style={{
            ...field,
            border: "none",
            background: "#e4ff3a",
            color: "#111",
            fontWeight: 650,
            cursor: "pointer",
          }}
        >
          Open the studio
        </button>
      </form>
    </main>
  );
}
