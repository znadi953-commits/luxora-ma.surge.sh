import type { Metadata } from "next";

import { shellFont } from "@/app-shell/font";
import { ContactLine, LegalPage } from "@/app-shell/legal";

import "@/app-shell/shell.css";

export const metadata: Metadata = { title: "Privacy Policy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <LegalPage title="Privacy Policy" updated="20 November 2026">
        <p>This policy explains what personal data Zin collects, why, and the choices you have.</p>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Account data:</strong> your name, e-mail address and a secure hash of your password (we never store the password itself).
          </li>
          <li>
            <strong>Usage data:</strong> your token balance and history (what tool was used and when), basic security data such as IP address and a device identifier to prevent abuse of free tokens.
          </li>
          <li>
            <strong>Content:</strong> the prompts, pictures and files you send and the results you create, so the tools can work and you can find your results again.
          </li>
          <li>
            <strong>Payment data:</strong> online payments are not yet activated on this site. When they are, they will be handled by our payment partner (merchant of record), and we will receive the purchase details (product, amount, status) but not your card number. Pilot customers currently receive proforma documents only — no card is charged through this site today.
          </li>
        </ul>
        <h2>Sign in with Google</h2>
        <p>If you choose “Sign in with Google”, Google shares with us your name, e-mail address and profile picture so we can create and secure your account. We request only these basic profile data (OpenID, e-mail, profile) — never your Google password, your Gmail content, your Drive files or your contacts. We use this information solely to sign you in and operate your account, and we do not sell it. You can disconnect at any time by deleting your account.</p>
        <h2>How we use it</h2>
        <p>To run your account and the tools, count and bill tokens, prevent fraud and abuse, keep the Service secure, answer support requests, and improve the product. We do not sell your personal data.</p>
        <h2>AI and service providers</h2>
        <p>To produce results, your prompts and attachments are sent to the AI providers that power each tool (such as Google Gemini, Groq, OpenRouter, OVHcloud, LLM7 and Hugging Face) and stored with our hosting providers (Vercel, Neon). These providers process the data on our behalf under their own terms. Avoid sending sensitive personal data you don’t want processed by AI.</p>
        <h2>Cookies</h2>
        <p>We use essential cookies only: one to keep you signed in and one to remember your device for your gallery. No advertising cookies.</p>
        <h2>Retention</h2>
        <p>We keep your account data while your account is open. You can ask us to delete your account and data at any time; billing records may be kept as long as the law requires.</p>
        <h2>Your rights</h2>
        <p>You can ask to access, correct, export or delete your personal data, or object to its processing.</p>
        <h2>Contact</h2>
        <p>
          For privacy questions or requests, <ContactLine />.
        </p>
      </LegalPage>
    </div>
  );
}
