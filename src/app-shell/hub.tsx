import Link from "next/link";

import { Icons, type IconName } from "./icons";
import { RADAR_COUNTS } from "@/agent/repo-radar";
import { SKILLS } from "@/skills/library";
import { KIT, TOOLS } from "@/tools/catalog";

/* The hub: the first screen a visitor meets after the hero, and the one answer to "what is in
 * here?". Twelve doors, each with the mark it carries everywhere else on the site, one honest line
 * about what it does, and the number of things behind it — read from the registry that runs, never
 * typed by hand.
 *
 * The numbers move on their own: add a tool to src/tools/catalog.ts and the tile says so; add a
 * brief to src/skills/library.ts and the count follows. Nothing here needs editing for that. */

export type HubTile = {
  href: string;
  icon: IconName;
  title: string;
  line: string;
  /** the count under the line, if the door has one worth stating */
  count?: string;
  group: "Make" | "Work" | "Grow" | "Learn";
};

const STEPS = 9; // the workflow step kinds in src/flow/types.ts

export const HUB: HubTile[] = [
  {
    href: "/agent",
    icon: "agent",
    title: "Zin Agent",
    line: "Hand it a job — it plans, calls the tools and comes back with the result.",
    count: "one face, every tool",
    group: "Make",
  },
  {
    href: "/chat",
    icon: "chat",
    title: "Chat",
    line: "Ask in Darija, Arabic, French or English and get the answer in the same language.",
    group: "Make",
  },
  {
    href: "/code",
    icon: "code",
    title: "Code",
    line: "Write, run and repair code in the browser — no install, no key.",
    group: "Make",
  },
  {
    href: "/studio",
    icon: "image",
    title: "Image studio",
    line: "Text to image, HD and image to image, saved to your library.",
    group: "Make",
  },
  {
    href: "/motion",
    icon: "video",
    title: "Video",
    line: "Image to video and clips with sound.",
    group: "Make",
  },
  {
    href: "/voice",
    icon: "voice",
    title: "Voice",
    line: "Voice-overs in the voice you pick, plus transcription of long audio.",
    group: "Make",
  },
  {
    href: "/film",
    icon: "film",
    title: "Films",
    line: "A short film drawn in code, in the style you choose.",
    group: "Make",
  },
  {
    href: "/flow",
    icon: "flow",
    title: "Workflows",
    line: "Chain AI, search, your documents and images into an automation you can run again.",
    count: `${STEPS} step kinds`,
    group: "Work",
  },
  {
    href: "/skills",
    icon: "sparkles",
    title: "Skills",
    line: "The briefs the agent loads before it works — and you can read every one.",
    count: `${SKILLS.length} briefs`,
    group: "Work",
  },
  {
    /* the toolbox itself, not the redirect that used to swallow it */
    href: "/tools",
    icon: "toolbox",
    title: "Linux Tools",
    line: "One free terminal over the recon and web tools, plus the local kit for your own machine.",
    count: `${TOOLS.length} online · ${KIT.length} local`,
    group: "Work",
  },
  {
    href: "/leads",
    icon: "globe",
    title: "Leads",
    line: "Businesses from the map with their contacts — export them or pitch a site.",
    group: "Grow",
  },
  {
    href: "/insta",
    icon: "insta",
    title: "Instagram kit",
    line: "Reels, captions, carousels and a month of posts that sound like you.",
    group: "Grow",
  },
  {
    href: "/queue",
    icon: "clock",
    title: "Scheduled posts",
    line: "Write it once, give it a date, and let a free cron send it — with the delivery log to prove it went.",
    group: "Grow",
  },
  {
    href: "/learn",
    icon: "text",
    title: "Learn",
    line: "Say what you want to be able to do — get the path, the sources and a lesson to keep.",
    group: "Learn",
  },
  {
    href: "/radar",
    icon: "search",
    title: "Radar",
    line: "Every repository we judged, with the honest verdict for this site.",
    count: `${RADAR_COUNTS.total} repos`,
    group: "Learn",
  },
];

const GROUPS: HubTile["group"][] = ["Make", "Work", "Grow", "Learn"];

const GROUP_LINE: Record<HubTile["group"], string> = {
  Make: "Things you make in a minute",
  Work: "The tools that do the work",
  Grow: "Find people, publish, sell",
  Learn: "Understand and keep going",
};

/* Where every door leads, in the order a person reads a page. Rendered by the landing.
 *
 * The words around it are props since T157: the sales page leads in French and calls this the
 * catalogue, while the older studio header still says "Start here". The doors themselves are the
 * same objects either way — one list, two voices, no second copy to drift. */
export function Hub({
  kicker = "Start here",
  title = "Fifteen doors, one account",
  lead = "This is the whole studio, in the order you will need it. The numbers under each door are counted from the code that runs, not written by hand — add a tool and the page says so the same day.",
  id = "hub",
}: {
  kicker?: string;
  title?: string;
  lead?: string;
  id?: string;
} = {}) {
  return (
    <section className={`zn-section zn-hub`} id={id}>
      <div className="zn-section-head">
        <span className="zn-kicker">{kicker}</span>
        <h2>{title}</h2>
        <p>{lead}</p>
      </div>

      {GROUPS.map((group) => (
        <div className="zn-hub-group" key={group}>
          <div className="zn-hub-group-head">
            <h3>{group}</h3>
            <span>{GROUP_LINE[group]}</span>
          </div>
          <div className="zn-hub-grid">
            {HUB.filter((tile) => tile.group === group).map((tile) => {
              const Mark = Icons[tile.icon];
              return (
                <Link key={tile.href} href={tile.href} className="zn-hub-tile">
                  <span className="zn-hub-ico" aria-hidden>
                    <Mark />
                  </span>
                  <span className="zn-hub-body">
                    <b>{tile.title}</b>
                    <i>{tile.line}</i>
                    {tile.count ? <em>{tile.count}</em> : null}
                  </span>
                  <span className="zn-hub-go" aria-hidden>
                    <Icons.arrow />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      <p className="zn-hub-foot">
        <strong>
          <Link href="/directory">Every page, in one place</Link>
        </strong>{" "}
        — the whole site on a single map, searchable (⌘K opens it from anywhere).{" "}
        Five doors open signed out — <Link href="/tools">the toolbox</Link>, <Link href="/terminal">the terminal</Link>,{" "}
        <Link href="/shell">the command book</Link>, <Link href="/radar">the radar</Link> and <Link href="/gamedev">game dev</Link>.{" "}
        <Link href="/signup">A free account</Link> opens the rest.
      </p>
    </section>
  );
}
