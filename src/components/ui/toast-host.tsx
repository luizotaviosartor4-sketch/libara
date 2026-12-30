"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Toast, type Notice } from "./toast";

const Say = createContext<(text: string, error?: boolean) => void>(() => {});
/** Avisa na página. Use quando o cartão que pediu o aviso some da lista logo depois. */
export const useSay = () => useContext(Say);

export function ToastHost({ children }: { children: React.ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const say = useCallback((text: string, error = false) => setNotice({ key: Date.now(), text, error }), []);
  return <Say.Provider value={say}>{children}<Toast notice={notice} onClose={() => setNotice(null)} /></Say.Provider>;
}
