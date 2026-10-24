import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { OpenHiggsfieldApp } from "@/openhiggsfield/openhiggsfield-app";

import "@/openhiggsfield/openhiggsfield.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-ohf-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Image & Video studio",
  robots: { index: false, follow: false },
};

/* Free runs on serverless hosts finish inside the server action (a video can
   take a couple of minutes when the free GPU queue is busy). 300 s is the
   Vercel Hobby ceiling. */
export const maxDuration = 300;

export default function OpenHiggsfieldPage() {
  return <OpenHiggsfieldApp fontClassName={inter.variable} />;
}
