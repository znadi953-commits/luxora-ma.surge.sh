import type { Metadata } from "next";

import { Landing } from "./landing";

/* / — صفحة الدخول الوحيدة (2026-11-20، طلب المالك) : عصرية واحترافية،
   أول ما يراه العميل هو زر التسجيل الذي يقوده مباشرة إلى الشات، وزر
   القائمة العلوي يجمع كل الصفحات (128) في لوحة واحدة منسدلة بأنيميشن.
   الزائر المسجل يُحوَّل إلى /chat في الـ proxy قبل الوصول إلى هنا.
   (الصفحة القديمة « Accueil » محفوظة في تاريخ git.) */
export const metadata: Metadata = {
  title: "Luxora Studio — Zin, l'agent qui travaille en darija",
  description: "Un agent intelligent qui parle darija et travaille avec vous : 576 spécialistes, services complets, prix du marché mondial en dirhams. Inscription Google ou e-mail, puis le chat complet.",
};

export default function HomePage() {
  return <Landing />;
}
