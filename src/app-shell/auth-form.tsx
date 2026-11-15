"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { formatPrice, formatTokens, type Pricing } from "@/billing/catalog";

import { Icons, ZinLogo } from "./icons";

/* Sign in / create account. After success the browser goes to ?next= (only same-site paths)
   or the dashboard. */

function safeNext(): string {
  if (typeof window === "undefined") return "/home";
  const next = new URLSearchParams(window.location.search).get("next") ?? "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") && !next.startsWith("/signup") ? next : "/home";
}

const SOCIAL_MESSAGE: Record<string, string> = {
  unconfigured: "That sign-in is not switched on yet — the owner has to add the app's client id in the admin screen. The e-mail and password form works now.",
  state: "That sign-in link expired or was opened in another browser. Try again.",
  denied: "You cancelled at the provider — nothing was shared.",
  email: "The provider did not share a verified e-mail, and an account needs one.",
  token: "The provider refused the handshake. Check the client secret in the admin screen.",
  profile: "The provider answered, but the profile could not be read. Try once more.",
  network: "The provider could not be reached from here. Try once more.",
  banned: "This account is closed. Contact support if you think that is a mistake.",
  limit: "Too many sign-ups from this network in an hour. Try later.",
  taken: "That e-mail is already used by another account.",
  missing: "That sign-in did not come back with a code. Start again.",
  provider: "Unknown provider.",
  nodb: "Accounts are not set up yet (no database).",
};

export function AuthForm({ mode, pricing }: { mode: "login" | "signup"; pricing: Pricing }) {
  const bonus = pricing.signupBonus;
  /* Ce que le bonus couvre vraiment, calculé depuis les prix du catalogue — jamais un chiffre écrit
     à la main dans la page. `Math.floor` : on annonce ce qui passe en entier, pas un arrondi flatteur. */
  const covers = [
    { what: "a website or an app built in the chat", count: Math.floor(bonus / pricing.costs.site) },
    { what: "pictures", count: Math.floor(bonus / pricing.costs.image) },
    { what: "video clips", count: Math.floor(bonus / pricing.costs.video) },
    { what: "chat messages", count: Math.floor(bonus / pricing.costs.chat) },
  ].filter((line) => line.count > 0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [terms, setTerms] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* which social doors are actually open: asked of the server, never assumed */
  const [social, setSocial] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/social/providers", { cache: "no-store" })
      .then((answer) => (answer.ok ? answer.json() : { providers: [] }))
      .then((data: { providers?: { id: string; label: string }[] }) => {
        if (alive) setSocial(Array.isArray(data.providers) ? data.providers : []);
      })
      .catch(() => undefined);
    const code = new URLSearchParams(window.location.search).get("social");
    if (code && SOCIAL_MESSAGE[code]) setError(SOCIAL_MESSAGE[code]!);
    return () => {
      alive = false;
    };
  }, []);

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
          {social.length ? (
            <>
              <div className="zn-auth-or">
                <span>or</span>
              </div>
              <div className="zn-auth-social">
                {social.map((provider) => (
                  <a key={provider.id} className="zn-btn zn-btn-lg" href={`/api/auth/social/start?provider=${provider.id}&next=${encodeURIComponent(safeNext())}`}>
                    {provider.id === "github" ? <Icons.terminal /> : <Icons.globe />}
                    Continue with {provider.label}
                  </a>
                ))}
              </div>
            </>
          ) : null}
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
        <div className="zn-auth-info">
          <section className="zn-auth-intro">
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
          </section>

          {/* ── ce que valent les jetons de bienvenue ─────────────────────────────────────────── */}
          <section className="zn-auth-block">
            <h2>What the {formatTokens(bonus)} free tokens cover</h2>
            <p>
              A new account starts with {formatTokens(bonus)} tokens, and every action says its price before it runs — nothing is charged after
              the fact. For scale, that first allowance is enough for:
            </p>
            <ul className="zn-auth-covers">
              {covers.map((line) => (
                <li key={line.what}>
                  <b>{line.count}</b> {line.what}
                </li>
              ))}
            </ul>
            <p>
              When it runs out you top up a pack ({pricing.packs.map((pack) => `${formatPrice(pack.price)} for ${formatTokens(pack.tokens)}`).join(", ")})
              or take a monthly plan from {formatPrice(Math.min(...pricing.plans.map((plan) => plan.price)))}. No card is needed to start, and there
              is nothing to cancel while you are on the free allowance.
            </p>
          </section>

          {/* ── les cinq questions qui reviennent ─────────────────────────────────────────────── */}
          <section className="zn-auth-block">
            <h2>Five questions people ask before signing up</h2>
            <dl className="zn-auth-faq">
              <div>
                <dt>Is my video uploaded somewhere?</dt>
                <dd>
                  No. The montage renders in your own browser with FFmpeg: the clips never leave the tab, and the MP4 is written on your device.
                </dd>
              </div>
              <div>
                <dt>Do I need a card to try it?</dt>
                <dd>No. The account opens with free tokens; a card only appears if you decide to buy more.</dd>
              </div>
              <div>
                <dt>Which languages does it work in?</dt>
                <dd>
                  French, English and Arabic, including right-to-left pages. The voice pages also read Darija, and they say when a text was
                  understood by keywords rather than by a model.
                </dd>
              </div>
              <div>
                <dt>I forgot my password — is there an e-mail to wait for?</dt>
                <dd>
                  It is reset for you from the support page, without an e-mail loop. <Link href="/support">Ask for a reset</Link>.
                </dd>
              </div>
              <div>
                <dt>What happens when the tokens run out?</dt>
                <dd>Nothing breaks and nothing renews by itself: the price of each action is shown, so you decide whether to top up.</dd>
              </div>
            </dl>
          </section>

          {/* ── où lire avant de décider ──────────────────────────────────────────────────────── */}
          <section className="zn-auth-block">
            <h2>Read before you decide</h2>
            <p>
              Everything the studio claims, it can show: what it sells, how a job runs from brief to delivery, and where it stops.
            </p>
            <nav className="zn-auth-links" aria-label="Read more about the studio">
              <Link href="/services">The nine things the studio does</Link>
              <Link href="/sequence">How a job runs, step by step</Link>
              <Link href="/inside">How the studio itself is built</Link>
              <Link href="/echelle">Where the studio stops, honestly</Link>
              <Link href="/support">Support and password reset</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </section>
        </div>
      </aside>
    </div>
  );
}
