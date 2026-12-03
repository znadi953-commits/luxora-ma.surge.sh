"use client";

import { useEffect } from "react";

/* Enregistre le service worker PWA (production uniquement : en dev, un SW
   servirait du vieux code et rendrait les bugs invisibles). */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* PWA indisponible : le site reste un site web normal, on ne casse rien. */
    });
  }, []);
  return null;
}
