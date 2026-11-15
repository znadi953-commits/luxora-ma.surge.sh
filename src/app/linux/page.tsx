import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { currentUser, isAdmin } from "@/auth/current";
import { publicUser } from "@/auth/users";
import { LinuxClient } from "@/linux-ui/linux-client";
import { LinuxLock } from "@/linux-ui/linux-lock";

import "@/app-shell/shell.css";
import "@/linux-ui/linux.css";

/* /linux — the Kali arsenal, and Holo Zin reading it out loud.
 *
 * T118, verbatim: «had page khasha tban ghir admin mol sit matbanch client ok dir lhaha chi admn mod
 * pass» — the owner only, with an admin password on it.
 *
 * The gate is decided HERE, on the server, not in the browser:
 *
 *   · the admin sees the page;
 *   · everyone else — signed in or not, client or stranger — receives the door
 *     (src/linux-ui/linux-lock.tsx), which carries no catalogue and no numbers.
 *
 * That is why this page is still listed as reachable in src/proxy.ts: the proxy's job is "signed in
 * or not", and this page's answer to a stranger has to be a door that explains itself, not a
 * redirect to a login form with no context. The page itself is the lock.
 */

export const metadata: Metadata = {
  title: "Kali arsenal",
  description: "Kali Linux on one page — the owner's copy: the metapackages, the repositories, and Holo Zin reading it out loud.",
  robots: { index: false, follow: false },
};

/* cookies + the database: never cached, never prerendered */
export const dynamic = "force-dynamic";

export default async function LinuxPage() {
  const user = await currentUser().catch(() => null);
  const owner = isAdmin(user);

  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current={owner ? "linux" : "home"} />
      {owner ? <LinuxClient /> : <LinuxLock me={user ? publicUser(user) : null} />}
    </div>
  );
}
