import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { ReviewClient } from "@/review-ui/review-client";

import "@/app-shell/shell.css";
import "@/review-ui/review.css";

export const metadata: Metadata = {
  title: "Review",
  description: "The changes the agent wants to make, waiting for your yes — with the exact payload in front of you.",
  robots: { index: false, follow: false },
};

export default function ReviewPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="review" />
      <ReviewClient />
    </div>
  );
}
