import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";
import { dirOf, getLang } from "@/i18n/server";
import { PAGE_META } from "@/i18n/meta";
import { runAtelier } from "@/atelier/run";
import { webSources } from "@/atelier/research";
import type { AtelierRun } from "@/atelier/types";
import { AtelierBoard } from "@/atelier-ui/board";

import "@/app-shell/shell.css";
import "@/visual/visual.css";
import "@/atelier-ui/board.css";

/* /tableau — la sortie d'une course, rendue côté serveur.
 *
 * Pourquoi une page à part : le tableau de l'atelier s'affiche après un appel à /api/atelier, donc il
 * n'existe qu'après un clic et n'existe pas pour un crawler. Cette page rend **une vraie course**
 * (mode plan : recherche publique + tri, zéro jeton, zéro outil lancé) pour qu'on puisse voir la
 * sortie sans rien lancer — et pour que la mise en page soit vérifiable par un portier.
 *
 * Ce qui est affiché est la course elle-même, pas une maquette : les chiffres viennent du tri, les
 * missions des outils réels, et si la recherche ne rend rien le tableau montre une course vide.
 */

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  const m = PAGE_META[lang].board;
  return {
    title: m.title,
    description: m.description,
    robots: { index: true, follow: true },
    alternates: { canonical: "/tableau" },
  };
}

export const dynamic = "force-dynamic";

/* one plan per language, kept ten minutes: a demo page must not hit the news feed on every visit */
const CACHE = new Map<string, { at: number; run: AtelierRun }>();
const TEN_MINUTES = 10 * 60 * 1000;

async function demoRun(lang: "fr" | "en" | "ar"): Promise<{ run: AtelierRun; live: boolean }> {
  const hit = CACHE.get(lang);
  if (hit && Date.now() - hit.at < TEN_MINUTES) return { run: hit.run, live: false };

  const brief = {
    topic: "artisanat marocain à Fès",
    goal: "une page de vente pour un atelier de zellige",
    lang,
    kinds: ["text", "image", "site"] as const,
    minutes: 10,
  };

  const budget = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("budget")), 8_000));
  try {
    const run = await Promise.race([
      runAtelier(
        { ...brief, kinds: [...brief.kinds] },
        {
          search: (query, language) => webSources(query, language),
          call: async () => ({ ok: false, summary: "démonstration : aucun outil n'est appelé" }),
          now: () => Date.now(),
        },
        { execute: false },
      ),
      budget,
    ]);
    CACHE.set(lang, { at: Date.now(), run });
    return { run, live: true };
  } catch {
    /* the news feed is slow or down: the board must still render, and it must say the research
       returned nothing rather than show yesterday's numbers as if they were today's */
    const empty = await runAtelier(
      { ...brief, kinds: [...brief.kinds] },
      { search: async () => [], call: async () => ({ ok: false, summary: "démonstration" }), now: () => Date.now() },
      { execute: false },
    );
    return { run: empty, live: false };
  }
}

export default async function BoardPage() {
  const lang = await getLang();
  const rtl = dirOf(lang) === "rtl";
  const { run } = await demoRun(lang);

  return (
    <div className={`zn ${shellFont.variable}`} lang={lang} dir={rtl ? "rtl" : "ltr"} data-lang={lang}>
      <AppNav current="tableau" lang={lang} />
      <main className="ztd-page">
        <AtelierBoard run={run} mode="plan" />
        <p className="ztd-page-note">
          Cette course a été calculée à l&apos;instant en mode plan : recherche publique et tri
          arithmétique, aucun outil lancé, aucun jeton dépensé. Pour lancer la vôtre — et voir le même
          tableau se remplir — ouvrez <a href="/atelier">l&apos;atelier</a>.
        </p>
      </main>
      <SiteFooter lang={lang} />
    </div>
  );
}
