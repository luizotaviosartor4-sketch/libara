"use client";

import { createPortal } from "react-dom";
import { FloatingSquares, Logo } from "@/components/ui";

/**
 * Abertura da LIBARA, enquanto o painel é preparado depois do login.
 * Não usar como fallback de <Suspense> no layout do painel: o Next prende a navegação de quem
 * toca no menu logo que a tela abre.
 */
export function BrandLoading() {
  return createPortal(
    <div role="status" className="brand-surface animate-late-in fixed inset-0 z-50 grid place-items-center [animation-delay:200ms]">
      <FloatingSquares />
      <div className="relative flex flex-col items-center gap-10">
        <Logo size="lg" inverted motion="loop" />
        <span aria-hidden className="block h-0.5 w-32 overflow-hidden rounded-full bg-white/10">
          <span className="animate-sweep block h-full w-1/2 rounded-full bg-accent-500" />
        </span>
      </div>
      <span className="sr-only">Entrando no LIBARA OS…</span>
    </div>,
    document.body,
  );
}
