"use client";

import { useEffect, useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import { formatBRL } from "@/lib/utils/format";
import { quoteAction } from "./actions";

type Quote = { unit_price: number; line_total: number; total_discount: number; quantity: number };

/** Simula o preço para a quantidade escolhida (mesma função de preço que o pedido usará). */
export function QuantitySimulator({ productId, unit, min, step }: { productId: string; unit: string; min: number; step: number }) {
  const first = Math.max(min, step) % step === 0 ? Math.max(min, step) : Math.ceil(Math.max(min, step) / step) * step;
  const [qty, setQty] = useState(first);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => {
      start(async () => setQuote(await quoteAction(productId, qty)));
    }, 250);
    return () => clearTimeout(t);
  }, [productId, qty]);

  const valid = qty >= min && qty % step === 0;
  const fix = (n: number) => Math.max(first, Math.round(n / step) * step || first);

  return (
    <div className="mt-4 border-t border-neutral-100 pt-4">
      <p className="text-sm font-medium text-navy-950">Simular quantidade</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-lg border border-neutral-300">
          <button type="button" aria-label="Diminuir" className="h-10 w-10 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40"
            disabled={qty - step < min} onClick={() => setQty((q) => fix(q - step))}><Minus className="mx-auto h-4 w-4" /></button>
          <input type="number" inputMode="numeric" aria-label="Quantidade" min={min} step={step} value={qty}
            onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
            onBlur={() => setQty((q) => fix(q))}
            className="h-10 w-20 border-x border-neutral-300 text-center text-sm tabular-nums focus:outline-none" />
          <button type="button" aria-label="Aumentar" className="h-10 w-10 text-neutral-600 hover:bg-neutral-50"
            onClick={() => setQty((q) => fix(q + step))}><Plus className="mx-auto h-4 w-4" /></button>
        </div>
        <div aria-live="polite" className={pending ? "opacity-60" : ""}>
          {!valid ? (
            <p className="text-xs text-red-600">Mínimo {min} {unit}{step > 1 ? `, em múltiplos de ${step}` : ""}.</p>
          ) : quote ? (
            <p className="text-sm">
              <span className="font-semibold tabular-nums text-navy-950">{formatBRL(quote.line_total)}</span>
              <span className="ml-2 text-neutral-500 tabular-nums">({formatBRL(quote.unit_price)}/{unit})</span>
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
