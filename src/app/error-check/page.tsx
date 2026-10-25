"use client";

/* A permanent, development-only way to look at the crash page: it renders the real
   component with the real error a browser translator causes. Production never serves
   it (the guard below answers 404), so it costs nothing and the page can always be
   checked by hand or by scripts/audit/audit_crash_page.py. */

import { notFound } from "next/navigation";

import ErrorPage from "@/app/error";

export default function ErrorCheck() {
  if (process.env.NODE_ENV === "production") notFound();
  const error = Object.assign(
    new Error("Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."),
    { digest: "dev-check" },
  );
  return <ErrorPage error={error} reset={() => undefined} />;
}
