import type { Metadata } from "next";

import { shellFont } from "@/app-shell/font";
import { ContactLine, LegalPage } from "@/app-shell/legal";

import "@/app-shell/shell.css";

export const metadata: Metadata = { title: "Refund Policy", alternates: { canonical: "/refunds" } };

export default function RefundsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <LegalPage title="Refund Policy" updated="24 October 2026">
        <p>We want you to be happy with Zin. This policy explains when you can get your money back.</p>
        <h2>Failed jobs</h2>
        <p>If a tool fails to deliver a result, the tokens for that job are returned to your balance automatically — no request needed.</p>
        <h2>Token packs</h2>
        <p>You can request a full refund within 14 days of purchase if you have not used the tokens from that pack. If you used part of them, we refund the unused share.</p>
        <h2>Monthly plans</h2>
        <p>You can cancel your plan at any time from the Tokens &amp; plans page; it will not renew and you keep it until the end of the paid period. You can request a refund of the latest renewal within 14 days if you have not used that month’s tokens.</p>
        <h2>How to ask</h2>
        <p>
          To request a refund, <ContactLine /> with the e-mail of your account and the order number from your receipt. Refunds are issued by our payment partner (Lemon Squeezy or Paddle) to your original payment method, usually within 5–10 business days. Refunded tokens are removed from your balance.
        </p>
      </LegalPage>
    </div>
  );
}
