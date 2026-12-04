import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
  STUDIO_BG,
  openGraphFor,
  twitterFor,
} from "@/site";

import { CrashGuard } from "@/app-shell/crash-guard";
import { PwaRegister } from "@/app-shell/pwa-register";
import { shellFont } from "@/app-shell/font";

import "./base.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s — ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: "ChatAgent",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  referrer: "origin-when-cross-origin",
  /* Nothing on the surface is a phone number, address, or email; leaving the
     heuristic on lets iOS Safari rewrite prompt text and model ids as links. */
  formatDetection: { telephone: false, address: false, email: false },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "ChatAgent", statusBarStyle: "black-translucent" },
  openGraph: openGraphFor({ path: "/" }),
  twitter: twitterFor(),
  /* Browsers' page translators rewrite the DOM under React (they wrap text nodes in
     <font>), and the app then dies with "Failed to execute 'removeChild'". Opting out
     is the documented fix; the agent still answers in the reader's own language. */
  other: { google: "notranslate" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

/* Every surface ships the same dark look, so the browser chrome is pinned to it. */
export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: STUDIO_BG,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/* What the site is, in the form search engines read. It says only what is true:
   a web application, free to start, made by Zin — no ratings or prices invented. */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#app` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "AI agent studio",
      operatingSystem: "Web",
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      featureList: [
        "An agent that runs tools step by step",
        "Chat that reads pictures",
        "Image and video generation",
        "Voice-overs and transcription",
        "Website building",
        "Free stock footage and a browser video editor",
        "Search-engine and contract reviews",
      ],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free to start: 7,000 tokens on sign-up, no card.",
      },
    },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" translate="no" className="notranslate">
      <body className={shellFont.variable}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
        <CrashGuard />
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
