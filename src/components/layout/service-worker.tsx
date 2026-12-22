"use client";

import { useEffect } from "react";

/** Registra o service worker (instalação como app e aviso de "sem conexão"). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((e) => console.error("[pwa]", e));
    }
  }, []);
  return null;
}
