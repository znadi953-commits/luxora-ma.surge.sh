import { cookies } from "next/headers";

import type { Lang } from "./lang";

/* The language of a page, read on the server.
 *
 * Until now the switch only moved the bar: a client picked English, the ribbon answered in English
 * and the page under it stayed French. That is worse than no switch — it looks like the site is
 * broken. So the pages that a client reads before signing in now read the cookie themselves and
 * render in that language, in the HTML, on the first paint.
 *
 * The trade is stated in the code that pays it: reading a cookie makes a page dynamic, so it is no
 * longer a file at the edge. For a page whose whole job is to be read in the reader's language,
 * that is the right trade.
 */

export const LANG_COOKIE = "zin_lang";

export function parseLang(value: string | undefined | null): Lang {
  return value === "en" || value === "ar" ? value : "fr";
}

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return parseLang(store.get(LANG_COOKIE)?.value);
}

/** `dir` for the surfaces that are actually translated: Arabic reads right to left */
export function dirOf(lang: Lang): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}
