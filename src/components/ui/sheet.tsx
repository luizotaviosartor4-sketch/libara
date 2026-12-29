"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useDragClose } from "./use-drag-close";
import { prefersCalm } from "./use-slide";

/** Janela que sobe da base no celular (fecha arrastando para baixo) e abre no centro no computador. Só existe enquanto aberta. */
export function Sheet({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const leaving = useRef(false);
  const drag = useDragClose(ref, "y", onClose);
  useEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);
  // Desce antes de sumir. A janela só deixa de existir quando quem a abriu recebe o onClose.
  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    const el = ref.current!;
    if (prefersCalm()) return onClose();
    const out = el.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(3rem)", opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" });
    // Se quem abriu decidir manter a janela, ela volta a aparecer.
    out.onfinish = () => { onClose(); setTimeout(() => { out.cancel(); leaving.current = false; }, 60); };
  }
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); leave(); } }} onClick={(e) => { if (e.target === ref.current) leave(); }}
      className="dialog-sheet mx-auto mb-0 mt-auto w-full max-w-md overscroll-contain rounded-t-3xl bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-navy-950/60 sm:mb-auto sm:rounded-3xl">
      <div className="px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">
        <div {...drag} className="sticky top-0 z-10 -mx-5 mb-2 flex touch-none items-start gap-3 bg-white px-5 pb-2 pt-5">
          <span aria-hidden className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-neutral-300 sm:hidden" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-navy-950">{title}</h2>
            {subtitle && <p className="break-words text-sm text-neutral-600">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Fechar" onClick={leave} className="-mr-2.5 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-neutral-600 transition hover:bg-neutral-100 active:scale-90"><X aria-hidden className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
