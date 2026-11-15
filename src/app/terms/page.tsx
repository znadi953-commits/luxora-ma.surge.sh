import type { Metadata } from "next";

import { shellFont } from "@/app-shell/font";
import { ContactLine, LegalPage } from "@/app-shell/legal";

import "@/app-shell/shell.css";

export const metadata: Metadata = { title: "Terms of Service", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <LegalPage title="Terms of Service" updated="24 October 2026">
        <p>These terms govern your use of Zin (the “Service”), an online AI workspace that lets you chat with AI models, build websites, create images, videos and voice-overs, research the web and find business leads. By creating an account or using the Service you agree to these terms.</p>
        <h2>1. Your account</h2>
        <p>You must be at least 16 years old and give a valid e-mail address. Keep your password safe; you are responsible for what happens in your account. One person may not create several accounts to collect free tokens.</p>
        <h2>2. Tokens, packs and plans</h2>
        <ul>
          <li>Usage is measured in tokens. The current price of each action is shown on the Tokens &amp; plans page before you use it.</li>
          <li>New accounts receive free welcome tokens. Purchased token packs do not expire.</li>
          <li>Monthly plans add their tokens at the start of each paid period and renew automatically until cancelled. You can cancel anytime; the plan stays active until the end of the period already paid.</li>
          <li>When a job fails, its tokens are returned to your balance automatically.</li>
          <li>Tokens have no cash value and cannot be transferred or exchanged for money, except as described in our Refund Policy.</li>
        </ul>
        <h2>3. Payments</h2>
        <p>Payments are processed by our online reseller and merchant of record (Lemon Squeezy or Paddle), which handles checkout, billing, taxes and invoices. Their buyer terms apply to your purchase. We never receive your full card details.</p>
        <h2>4. Acceptable use</h2>
        <p>Do not use the Service to create or share content that is illegal, sexual content involving minors, harassment, hateful or violent content, malware, spam, impersonation or deceptive material, or content that infringes the rights of others. Do not try to break, overload or resell the Service, or scrape it automatically. We may suspend accounts that break these rules.</p>
        <h2>5. Your content</h2>
        <p>You keep the rights to what you upload and to the results you create, and you may use them commercially, within the law and the licences of the underlying AI models. You give us the limited permission needed to process and store your content to run the Service. AI results can be inaccurate or similar to other content: check them before you rely on them or publish them.</p>
        <h2>6. Third-party services</h2>
        <p>Zin uses third-party AI models and services (for example Google Gemini, Groq, OpenRouter, OVHcloud, LLM7, Hugging Face and public web sources). Their availability can change, and some tools may be slower or temporarily unavailable.</p>
        <h2>7. Availability and changes</h2>
        <p>We work to keep the Service available but do not guarantee it will be uninterrupted. We may change features and prices; price changes never affect tokens you already have.</p>
        <h2>8. Liability</h2>
        <p>The Service is provided “as is”. To the extent allowed by law, we are not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim.</p>
        <h2>9. Ending</h2>
        <p>You can stop using the Service and ask us to delete your account at any time. We may end or suspend accounts that break these terms.</p>
        <h2>10. Contact</h2>
        <p>
          Questions about these terms? <ContactLine />.
        </p>
      </LegalPage>
    </div>
  );
}
