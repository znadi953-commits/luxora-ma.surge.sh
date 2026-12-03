import type { Metadata } from "next";
import Link from "next/link";

import { currentUser, isAdmin } from "@/auth/current";
import { SentinelClient } from "@/security-ui/sentinel-client";

import "@/security-ui/sentinel.css";

export const metadata: Metadata = {
  title: "SENTINEL — الوكيل الدفاعي",
  description: "لوحة المالك: الهجمات المكتشفة على Luxora Studio، الأدلة، والحظر.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/* /sentinel — لوحة الوكيل الدفاعي. للمالك فقط (admin) : الباقي كيشوف باب
   مغلق بلا حتى رقم، بحال /linux. الحارس هنا في الخادم، ماشي في المتصفح. */
export default async function SentinelPage() {
  const user = await currentUser().catch(() => null);
  if (!isAdmin(user)) {
    return (
      <main className="sen-lock">
        <h1>🛡️ SENTINEL</h1>
        <p>هذه لوحة الوكيل الدفاعي ديال الموقع — خاصة بمالك الموقع فقط. لا تحتوي على أي خدمة للزوار.</p>
        <p><Link href="/chat">← الرجوع إلى الشات</Link></p>
      </main>
    );
  }
  return (
    <main style={{ background: "radial-gradient(800px 420px at 85% -5%, rgba(123,63,242,.35), transparent 60%), #07070a", minHeight: "100dvh" }}>
      <SentinelClient />
    </main>
  );
}
