import type { Metadata } from "next";

import { SentinelDashboardClient } from "@/security-ui/sentinel-dashboard-client";

import "@/security-ui/sentinel.css";

export const metadata: Metadata = {
  title: "SENTINEL — لوحة العميل",
  description: "لوحة استعمال خدمة SENTINEL: حصتك الشهرية وآخر الهجمات المكتشفة على موقعك.",
  robots: { index: false, follow: false },
};

export default function SentinelDashboardPage() {
  return (
    <main style={{ background: "radial-gradient(800px 420px at 85% -5%, rgba(123,63,242,.35), transparent 60%), #07070a", minHeight: "100dvh" }}>
      <SentinelDashboardClient />
    </main>
  );
}
