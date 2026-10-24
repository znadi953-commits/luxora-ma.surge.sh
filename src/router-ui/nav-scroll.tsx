"use client";

import { useEffect } from "react";

/* On phones the section links scroll sideways: bring the current one into view. */
export function NavScroll() {
  useEffect(() => {
    const links = document.querySelector<HTMLElement>(".rt-links");
    const current = links?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!links || !current || links.scrollWidth <= links.clientWidth) return;
    links.scrollLeft = Math.max(0, current.offsetLeft - (links.clientWidth - current.offsetWidth) / 2);
  }, []);
  return null;
}
