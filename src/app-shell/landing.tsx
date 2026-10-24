import Link from "next/link";

import { formatPrice, formatTokens, type Pricing } from "@/billing/catalog";

import { Icons, ZinLogo, type IconName } from "./icons";
import { SiteFooter } from "./site-footer";

/* The public home page: what Zin does, how it works, prices and questions. */

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "agent", title: "Zin Agent", text: "Give it a task — research, a lead list, a website, a promo video — and it plans, uses the tools and delivers the result." },
  { icon: "chat", title: "Chat that sees", text: "Ask anything in your language. Send a screenshot and say “make one like this” — it reads the picture and builds it." },
  { icon: "site", title: "Websites & apps", text: "Professional, phone-ready sites and small apps from one message. Preview live, edit by chatting, publish with a link." },
  { icon: "image", title: "Image & video studio", text: "Text to image, HD images, image to video and clips with sound — all in one gallery." },
  { icon: "voice", title: "Voice studio", text: "Natural voice-overs in many languages, transcription of long audio, and voice cloning." },
  { icon: "film", title: "Films, editor & motion", text: "Short films drawn in code in 157 styles — watercolor, anime, woodcut, 3D — plus a video editor for clips, voice, music and subtitles." },
  { icon: "insta", title: "Instagram growth kit", text: "Reel scripts, captions, carousels, stories, replies and a 30-day plan that sound like you." },
  { icon: "leads", title: "Leads finder", text: "Businesses from Google Maps with phones, websites, e-mails and socials — export or pitch them a site." },
  { icon: "flow", title: "Workflows", text: "Chain AI, web search, documents and images into automations you can run again and again." },
  { icon: "terminal", title: "Linux Tools", text: "sherlock, spiderfoot, scrapy, yt-dlp, nmap, wireshark and open-interpreter as one free terminal — plus the local kit of 14 projects." },
  { icon: "gamepad", title: "Zin Ops", text: "A 3D wave shooter that runs in the browser — three.js arena, automatic rifle, endless waves. Free, nothing to install, your machine does the rendering." },
  { icon: "chip", title: "RE lab", text: "Reverse engineering on any file: ELF, PE, Mach-O, WASM, APK/DEX, ZIP, packet captures and JavaScript bundles — strings, entropy, hashes, hidden files and leaked keys, with nothing executed." },
];

const FAQ: { q: string; a: string }[] = [
  { q: "What is a token?", a: "Tokens are how Zin counts usage. A chat message uses 10 tokens, an image 50, a website 150, a video clip 400. You see the price of everything, and failed jobs are refunded automatically." },
  { q: "Is it really free to start?", a: "Yes. Every new account gets free tokens to try everything — no card needed. When they run out, top up from $3 or pick a monthly plan." },
  { q: "Do my tokens expire?", a: "Tokens you buy never expire. Plan tokens are added every month while your plan is active, and unused ones stay in your balance." },
  { q: "Can I cancel my plan?", a: "Anytime, in one click from the Tokens & plans page. You keep your plan until the end of the period you paid for." },
  { q: "How do I pay?", a: "By card, PayPal, Apple Pay or Google Pay through our payment partner, who handles the checkout, taxes and invoices securely. We never see your card details." },
  { q: "Which languages does Zin speak?", a: "English, French, Arabic, Spanish, Moroccan Darija and many more. Write in your language and Zin answers in it." },
  { q: "Who owns what I create?", a: "You do. Images, videos, texts and websites you make with Zin are yours to use, including commercially, within our Terms." },
];

function examples(pricing: Pricing) {
  const bonus = pricing.signupBonus;
  const c = pricing.costs;
  const n = (cost: number) => (cost > 0 ? formatTokens(Math.floor(bonus / cost)) : "∞");
  return [
    { label: "chat messages", value: n(c.chat) },
    { label: "images", value: n(c.image) },
    { label: "websites", value: n(c.site) },
    { label: "video clips", value: n(c.video) },
  ];
}

export function Landing({ pricing }: { pricing: Pricing }) {
  const pack = pricing.packs[0];
  return (
    <>
      <header className="zn-land-nav">
        <ZinLogo href="/" />
        <nav aria-label="Sections">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </nav>
        <span className="zn-nav-spacer" />
        <Link href="/login" className="zn-btn zn-btn-ghost zn-btn-sm zn-land-signin">
          Sign in
        </Link>
        <Link href="/signup" className="zn-btn zn-btn-primary zn-btn-sm">
          Get started
        </Link>
      </header>

      <main>
        <section className="zn-hero">
          <span className="zn-eyebrow">
            <span className="zn-badge zn-badge-accent">New</span> Zin Agent does the work for you
          </span>
          <h1>
            Your AI team for <em>content, websites</em> and growth
          </h1>
          <p className="zn-lead">
            Chat, build websites, create images and videos, write Instagram posts and find new clients — or hand the whole task to Zin Agent. Start with {formatTokens(pricing.signupBonus)} free tokens.
          </p>
          <div className="zn-hero-cta">
            <Link href="/signup" className="zn-btn zn-btn-primary zn-btn-lg">
              Start free — {formatTokens(pricing.signupBonus)} tokens <Icons.arrow />
            </Link>
            <a href="#pricing" className="zn-btn zn-btn-lg">
              See pricing
            </a>
          </div>
          <div className="zn-hero-note">No card needed · Works in English, French, Arabic &amp; Darija</div>

          <div className="zn-demo" aria-label="Example: Zin Agent at work">
            <div className="zn-demo-bar">
              <i />
              <i />
              <i />
            </div>
            <div className="zn-demo-grid">
              <div className="zn-demo-chat">
                <div className="zn-bubble zn-bubble-user">Find cafés in Casablanca without a website, get their contacts, and build a landing page for the best one.</div>
                <div className="zn-bubble zn-bubble-ai">
                  <div className="zn-demo-steps">
                    <div className="zn-demo-step">
                      <span className="zn-check">
                        <Icons.check />
                      </span>
                      <span>
                        <b>Finding businesses</b> — 20 cafés found
                      </span>
                    </div>
                    <div className="zn-demo-step">
                      <span className="zn-check">
                        <Icons.check />
                      </span>
                      <span>
                        <b>Looking for e-mails</b> — 12 contacts
                      </span>
                    </div>
                    <div className="zn-demo-step">
                      <span className="zn-check">
                        <Icons.check />
                      </span>
                      <span>
                        <b>Building a website</b> — “Café Atlas” ready to publish
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="zn-demo-media">
                <div className="zn-demo-tile" style={{ background: "linear-gradient(135deg,#3b2a1a,#7a4b22 55%,#d9a35b)" }}>
                  <span>Website · Café Atlas</span>
                </div>
                <div className="zn-demo-tile" style={{ background: "linear-gradient(160deg,#0f2a2e,#1f6f6a 60%,#8fe3c7)" }}>
                  <span>Promo reel · 9:16</span>
                </div>
                <div className="zn-demo-tile" style={{ background: "linear-gradient(150deg,#2b1036,#7b2f8c 55%,#f08bd0)" }}>
                  <span>Instagram carousel</span>
                </div>
                <div className="zn-demo-tile" style={{ background: "linear-gradient(140deg,#141a02,#4c6300 55%,#d1fe17)" }}>
                  <span>Voice-over · Darija</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="zn-section" id="features">
          <div className="zn-section-head">
            <span className="zn-kicker">Everything in one place</span>
            <h2>One account. Every AI tool you need.</h2>
            <p>Stop juggling ten apps. Zin brings the best free and open AI models together behind one simple interface.</p>
          </div>
          <div className="zn-grid-3">
            {FEATURES.map((feature) => {
              const Icon = Icons[feature.icon];
              return (
                <div className="zn-feature" key={feature.title}>
                  <div className="zn-ico">
                    <Icon />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="zn-section" id="how">
          <div className="zn-section-head">
            <span className="zn-kicker">How it works</span>
            <h2>From idea to result in minutes</h2>
          </div>
          <div className="zn-grid-3 zn-steps">
            <div className="zn-step-card">
              <h3>Create your free account</h3>
              <p>Sign up with your e-mail and get {formatTokens(pricing.signupBonus)} tokens to try everything.</p>
            </div>
            <div className="zn-step-card">
              <h3>Ask, or give a task</h3>
              <p>Chat with Zin, open a tool, or let Zin Agent plan and do the whole job step by step.</p>
            </div>
            <div className="zn-step-card">
              <h3>Download, publish, grow</h3>
              <p>Save images and videos, publish websites with a link, export leads and post your content.</p>
            </div>
          </div>
        </section>

        <section className="zn-section" id="pricing">
          <div className="zn-section-head">
            <span className="zn-kicker">Pricing</span>
            <h2>Simple, pay for what you use</h2>
            <p>
              Start free. Top up when you need — {pack ? `${formatTokens(pack.tokens)} tokens for ${formatPrice(pack.price)}` : "from a few dollars"} — or save with a monthly plan.
            </p>
          </div>
          <div className="zn-price-grid">
            {pack ? (
              <div className="zn-price">
                <div className="zn-price-top">
                  <h3>Pay as you go</h3>
                  <span className="zn-badge">One-time</span>
                </div>
                <div className="zn-price-amount">{formatPrice(pack.price)}</div>
                <div className="zn-price-tokens">{formatTokens(pack.tokens)} tokens</div>
                <ul>
                  <li>
                    <span className="zn-check">
                      <Icons.check />
                    </span>
                    Tokens never expire
                  </li>
                  <li>
                    <span className="zn-check">
                      <Icons.check />
                    </span>
                    Every tool included
                  </li>
                  <li>
                    <span className="zn-check">
                      <Icons.check />
                    </span>
                    Buy again anytime
                  </li>
                </ul>
                <Link href="/signup" className="zn-btn">
                  Get started
                </Link>
              </div>
            ) : null}
            {pricing.plans.map((plan) => (
              <div className="zn-price" key={plan.id} data-popular={plan.popular === true}>
                <div className="zn-price-top">
                  <h3>{plan.name}</h3>
                  {plan.popular ? <span className="zn-badge zn-badge-accent">Most popular</span> : <span className="zn-badge">Monthly</span>}
                </div>
                <div className="zn-price-amount">
                  {formatPrice(plan.price)}
                  <small>/month</small>
                </div>
                <div className="zn-price-tokens">{formatTokens(plan.tokens)} tokens / month</div>
                <ul>
                  {plan.perks.map((perk) => (
                    <li key={perk}>
                      <span className="zn-check">
                        <Icons.check />
                      </span>
                      {perk}
                    </li>
                  ))}
                </ul>
                <Link href="/signup" className={plan.popular ? "zn-btn zn-btn-primary" : "zn-btn"}>
                  Choose {plan.name}
                </Link>
              </div>
            ))}
          </div>
          <div className="zn-card" style={{ marginTop: 18, display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <strong>What can {formatTokens(pricing.signupBonus)} free tokens do?</strong>
              <div className="zn-faint" style={{ fontSize: 13.5 }}>
                Any mix of these — chat {pricing.costs.chat} · image {pricing.costs.image} · website {pricing.costs.site} · video {pricing.costs.video} tokens
              </div>
            </div>
            <div className="zn-row" style={{ gap: 22 }}>
              {examples(pricing).map((example) => (
                <div key={example.label} style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 24, fontWeight: 760, letterSpacing: "-0.03em" }}>~{example.value}</div>
                  <div className="zn-faint" style={{ fontSize: 12.5 }}>
                    {example.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="zn-section" id="faq">
          <div className="zn-section-head">
            <span className="zn-kicker">FAQ</span>
            <h2>Questions, answered</h2>
          </div>
          <div className="zn-faq">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <div style={{ padding: "0 20px" }}>
          <div className="zn-cta-band">
            <h2>Ready to get more done with AI?</h2>
            <p>Join free and get {formatTokens(pricing.signupBonus)} tokens today.</p>
            <Link href="/signup" className="zn-btn zn-btn-primary zn-btn-lg">
              Create my free account <Icons.arrow />
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
