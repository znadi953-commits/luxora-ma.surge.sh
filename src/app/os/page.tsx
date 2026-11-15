import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { currentUser } from "@/auth/current";
import { listRuns } from "@/agent/runs";
import { currentDeviceId, listAssets } from "@/gallery";
import { MapDock } from "@/app-shell/map-dock";
import { OsShell } from "@/os-ui/os-shell";

import "@/app-shell/shell.css";
import "@/os-ui/os.css";

/* /os — Zin as a desk.
 *
 * The ask was a picture: a desktop operating system with a rail of places on the left, one card in
 * the middle that says what day it is and takes one instruction, the work in progress under it, and
 * a file window on the right. This is that, with Zin inside it — and with the rule that nothing on
 * the screen may be an ornament: every mission is a run this account really made, every file is one
 * this device really holds, the prayer times come from the sun (src/islam/prayer.ts), the fixtures
 * from the public feed (/api/match), and the box in the middle goes to the same agent as everything
 * else.
 */

export const metadata: Metadata = {
  title: "Zin OS",
  description: "Votre matin, vos missions et vos fichiers — tout au même endroit.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function OsPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/os");

  const cookieDevice = await currentDeviceId();
  const devices = [...new Set([cookieDevice, user.device_id].filter((id): id is string => Boolean(id && id.trim())))];
  const [runs, assets] = await Promise.all([
    listRuns(user.id, 6).catch(() => []),
    listAssets(devices, { limit: 40 }).catch(() => []),
  ]);

  const name = (user.name || user.email.split("@")[0] || "").trim();

  return (
    <>
      <OsShell
        name={name}
        runs={runs.map((run) => ({
          id: run.id,
          prompt: run.prompt,
          answer: run.answer,
          ms: run.ms,
          when: run.created_at,
          verdict: run.verdict ?? "",
        }))}
        assets={assets.map((asset) => ({
          id: asset.id,
          kind: asset.kind,
          title: asset.title || asset.kind,
          url: asset.url,
          when: asset.createdAt,
        }))}
      />
      <MapDock />
    </>
  );
}
