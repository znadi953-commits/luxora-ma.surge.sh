import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { feed } from "@/live/hackernews";
import { NewsClient } from "@/news-ui/news-client";

import "@/app-shell/shell.css";

/* /news — Hacker News on this site.
 *
 * The first paint comes from the server: the top stories are fetched here, so the page is readable
 * before any JavaScript runs. Everything after that (the other five feeds, the search, the comments)
 * goes through /api/news, which is this site's own door onto the official Hacker News API
 * (github.com/HackerNews/API) — keyless, and one request instead of thirty-one.
 */

export const metadata: Metadata = {
  title: "Hacker News, readable — Zin",
  description: "The Hacker News front page, six feeds, full-archive search and the comments — read through one request, with no account.",
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default async function NewsPage() {
  const stories = await feed("top", 30).catch(() => []);
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="news" />
      <NewsClient initial={stories} feed="top" />
      <SiteFooter />
    </div>
  );
}
