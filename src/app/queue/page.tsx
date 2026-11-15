import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { QueueClient } from "@/publish-ui/queue-client";

import "@/app-shell/shell.css";
import "@/publish-ui/queue.css";

export const metadata: Metadata = {
  title: "Scheduled posts",
  description: "A queue with a date on every row, and the free ways to wake it up: a GitHub Action every 15 minutes, or a daily Vercel cron.",
  robots: { index: false, follow: false },
};

export default function QueuePage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="queue" />
      <QueueClient />
    </div>
  );
}
