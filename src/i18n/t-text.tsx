"use client";

import type { ElementType, ReactNode } from "react";

import { t, useLang, type Lang } from "./lang";

/* A translated string, anywhere in a server-rendered page.
 *
 * The page ships in French (it is prerendered and kept at the edge, which is what makes it fast) and
 * a reader who chose English or Arabic gets the swap after hydration. The cost is a flash of French
 * on the first paint for those two readers; the alternative — reading the cookie on the server —
 * would turn every page dynamic and cost a cache hit for everybody. */

export function T({
  k,
  as: Tag = "span",
  className,
  before,
  after,
}: {
  k: string;
  as?: ElementType;
  className?: string;
  before?: ReactNode;
  after?: ReactNode;
}) {
  const [lang] = useLang();
  return (
    <Tag className={className}>
      {before}
      {t(k, lang)}
      {after}
    </Tag>
  );
}

/** the language itself, for a component that has to branch on it (a direction, a font) */
export function useLanguage(): [Lang] {
  const [lang] = useLang();
  return [lang];
}
