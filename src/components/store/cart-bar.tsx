"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatBRL } from "@/lib/utils/format";

/** Lugar das barras flutuantes da loja no celular: logo acima dos atalhos. */
export const ABOVE_TABS = "fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md lg:hidden";

/** O carrinho sempre à mão no celular, com quanto falta para o pedido mínimo. */
export function CartBar({ count, total, min, saving }: { count: number; total: number; min: number; saving: boolean }) {
  const short = min > 0 ? Math.max(0, min - total) : 0;
  return (
    <div className={ABOVE_TABS}>
      <Link href="/loja/carrinho" className="btn-shine animate-enter block overflow-hidden rounded-2xl bg-accent-500 text-navy-950 shadow-[0_14px_30px_-10px_rgb(0_0_0/0.45)] transition active:scale-[0.98]">
        <span className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span className="min-w-0 flex-1">
            <span className={`block text-base font-semibold leading-tight tabular-nums transition ${saving ? "opacity-50" : ""}`}>{formatBRL(total)}</span>
            <span className="block truncate text-xs">{short > 0 ? `Faltam ${formatBRL(short)} para o mínimo` : `${count} ${count === 1 ? "produto" : "produtos"} no carrinho`}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold">Ver carrinho<ArrowRight aria-hidden className="h-4 w-4" /></span>
        </span>
        {short > 0 && <span aria-hidden className="block h-1 bg-navy-950/15"><span className="block h-full bg-navy-950 transition-[width] duration-500" style={{ width: `${(total / min) * 100}%` }} /></span>}
      </Link>
    </div>
  );
}
