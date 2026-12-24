"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils/format";

export type Notice = { key: number; text: string; error?: boolean };

/** Aviso na base da tela, com ações opcionais. Some sozinho; erros ficam um pouco mais. */
export function Toast({ notice, onClose, children }: { notice: Notice | null; onClose: () => void; children?: React.ReactNode }) {
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(onClose, notice.error ? 9000 : 7000);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- o tempo conta a partir do aviso
  }, [notice]);
  // Um aviso por vez na tela: o mais novo fecha os de outros componentes.
  const key = notice?.key;
  useEffect(() => {
    if (key === undefined) return;
    window.dispatchEvent(new CustomEvent("libara:toast", { detail: key }));
    const other = (e: Event) => { if ((e as CustomEvent<number>).detail !== key) onClose(); };
    window.addEventListener("libara:toast", other);
    return () => window.removeEventListener("libara:toast", other);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só importa qual aviso está aberto
  }, [key]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 lg:bottom-5 flex justify-center">
      {notice && (
        <div key={notice.key} className={cn("animate-enter pointer-events-auto w-full max-w-md rounded-2xl p-4 text-white shadow-2xl", notice.error ? "bg-red-700" : "brand-surface")}>
          <div className="flex items-start gap-3">
            {!notice.error && <span aria-hidden className="animate-dot-drop mt-1 h-3.5 w-3.5 shrink-0 rounded-[22%] bg-accent-500" />}
            <p className="min-w-0 flex-1 break-words text-sm font-medium">{notice.text}</p>
            <button type="button" aria-label="Fechar aviso" onClick={onClose} className="-m-2 p-2"><X aria-hidden className="h-4 w-4" /></button>
          </div>
          {children && <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{children}</div>}
        </div>
      )}
    </div>
  );
}
