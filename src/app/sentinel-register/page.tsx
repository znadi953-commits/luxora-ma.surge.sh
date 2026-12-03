import type { Metadata } from "next";

import { SentinelRegisterClient } from "@/security-ui/sentinel-register-client";

import "@/security-ui/sentinel.css";

export const metadata: Metadata = {
  title: "SENTINEL — تسجيل عميل",
  description: "سجل موقعك أو شركتك في خدمة SENTINEL الدفاعية واحصل على مفتاح API خاص بك ولوحة استعمال.",
};

export default function SentinelRegisterPage() {
  return (
    <main style={{ background: "radial-gradient(800px 420px at 85% -5%, rgba(123,63,242,.35), transparent 60%), #07070a", minHeight: "100dvh" }}>
      <SentinelRegisterClient />
    </main>
  );
}
