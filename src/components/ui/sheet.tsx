"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Janela que sobe da base no celular e abre no centro no computador. Só existe enquanto aberta. */
export function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="dialog-sheet mx-auto mb-0 mt-auto w-full max-w-md rounded-t-3xl bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-navy-950/60 sm:mb-auto sm:rounded-3xl">
      <div className="p-5 pb-7">
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-navy-950">{title}</h2>
            {subtitle && <p className="break-words text-sm text-neutral-600">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} className="-m-2 rounded-xl p-2 text-neutral-600 hover:bg-neutral-100"><X aria-hidden className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
