import type { Metadata } from "next";
import Link from "next/link";

import { FREE_STACK } from "@/agent/free-stack";
import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { Icons } from "@/app-shell/icons";
import { SiteFooter } from "@/app-shell/site-footer";

import "@/app/base.css";
import "@/app-shell/shell.css";

/* /free — where a project can live without paying, written down.

   The knowledge already existed inside the agent (src/agent/free-stack.ts answers "where do I host
   this for free"): what was missing was the page. Both now read the same table, so the site and the
   agent can never disagree about an address or a catch.

   The rule for every row is honesty about the catch: a "free tier" that pauses, a domain that is
   free for a year and paid after, a video host that bills the moment it works. A list of prices
   without the catches is an advertisement, not a tool. */

export const metadata: Metadata = {
  title: "Free stack",
  description:
    "Where a site, a database, e-mail, a cron, a model or a domain can run for nothing — with the catch on each one written down, and the steps from a Zin page to your own address.",
  robots: { index: true, follow: true },
};

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Build the page in Zin",
    body: (
      <>
        Ask in the <Link href="/chat">chat</Link>, or build it in the console. You see the page before anything leaves the site.
      </>
    ),
  },
  {
    title: "Take the folder",
    body: (
      <>
        Press <strong>⬇ GitHub Pages</strong> next to the page. You get a zip with everything a host expects: the page, a 404 page,
        robots, a sitemap, a manifest, a favicon, a README and a workflow.
      </>
    ),
  },
  {
    title: "Unzip and push",
    body: <>Create an empty repository, drop the unzipped folder in it, commit and push. No build step, no installer, no account on Zin needed after this.</>,
  },
  {
    title: "Switch Pages on",
    body: (
      <>
        In the repository: <strong>Settings → Pages → Source: GitHub Actions</strong>. The workflow in the folder publishes on every push.
        Your address is <code>you.github.io/repo</code> from the first run.
      </>
    ),
  },
  {
    title: "Your own name, later",
    body: (
      <>
        A domain is the one part that usually costs money. The <em>domain</em> row below has the honest options, and the README in the folder
        explains the CNAME file that points a domain at the site.
      </>
    ),
  },
];

export default function FreePage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="free" />
      <main className="zn-page">
        <h1 className="zn-h1">
          <Icons.tag /> Free stack
        </h1>
        <p className="zn-sub">
          {FREE_STACK.length} kinds of thing a project needs, and where each one can run for nothing — with the catch written next to it. The agent
          answers from this same table, so it cannot tell you something this page denies. Prices change; the linked page is the truth.
        </p>

        <section className="zn-stack" aria-labelledby="steps-heading" style={{ marginTop: 18 }}>
          <h2 className="zn-h2" id="steps-heading">
            From a page to your own address
          </h2>
          <ol className="zn-stack" style={{ margin: 0, paddingLeft: 20, gap: 10 }}>
            {STEPS.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <div className="zn-sub" style={{ margin: "2px 0 0" }}>
                  {step.body}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="zn-stack" aria-labelledby="rows-heading" style={{ marginTop: 26 }}>
          <h2 className="zn-h2" id="rows-heading">
            What runs for free
          </h2>
          {FREE_STACK.map((entry) => (
            <article key={entry.id} className="zn-card zn-stack" data-free={entry.id}>
              <div className="zn-row" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                <h3 style={{ margin: 0, fontSize: 15.5, letterSpacing: "-0.01em" }}>{entry.need}</h3>
                <code className="zn-faint" style={{ fontSize: 12 }}>
                  {entry.id}
                </code>
              </div>
              <ul className="zn-stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
                {entry.picks.map((pick) => {
                  const internal = pick.home.startsWith("/");
                  return (
                    <li key={pick.name}>
                      <div className="zn-row" style={{ gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                        <strong>{pick.name}</strong>
                        {internal ? (
                          <Link className="zn-btn zn-btn-sm zn-btn-ghost" href={pick.home}>
                            open in Zin
                          </Link>
                        ) : (
                          <a className="zn-btn zn-btn-sm zn-btn-ghost" href={pick.home} target="_blank" rel="noreferrer noopener">
                            their page
                          </a>
                        )}
                      </div>
                      <p className="zn-sub" style={{ margin: "3px 0 0" }}>
                        {pick.free}
                      </p>
                    </li>
                  );
                })}
              </ul>
              {entry.note ? (
                <p className="zn-faint" style={{ margin: 0, fontSize: 13 }}>
                  <strong>The catch:</strong> {entry.note}
                </p>
              ) : null}
            </article>
          ))}
        </section>

        <p className="zn-faint" style={{ marginTop: 18, fontSize: 13 }}>
          Nothing on this page is an affiliate link, and no service pays to be listed here. If a free tier stops being free, the row is wrong and
          should be corrected — the table lives in <code>src/agent/free-stack.ts</code>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
