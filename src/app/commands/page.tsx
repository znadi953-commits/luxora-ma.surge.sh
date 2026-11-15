import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { CommandBookClient } from "@/commands-ui/commandbook-client";

import "@/app-shell/shell.css";
import "@/commands-ui/commandbook.css";

export const metadata: Metadata = {
  title: "Command book",
  description:
    "The shell in one page: find files, replace text in place, read JSON, check a port, follow a log — with the trap in each command marked.",
  robots: { index: false, follow: false },
};

export default function CommandsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="commands" />
      <CommandBookClient />
    </div>
  );
}
