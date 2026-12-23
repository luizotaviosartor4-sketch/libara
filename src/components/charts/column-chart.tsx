"use client";

import { useRef, useState } from "react";
import { niceMax } from "@/lib/crm/dashboard";
import { cn } from "@/lib/utils/format";

export type Point = { label: string; long: string; value: number };

/** Colunas de uma única série. Toque, mouse ou setas do teclado mostram o valor; a tabela traz todos. */
export function ColumnChart({ points, name }: { points: Point[]; name: string }) {
  const plot = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((p) => p.value)));
  const total = points.reduce((n, p) => n + p.value, 0);
  const shown = active === null ? null : points[active];
  const ticks = [0, Math.floor((points.length - 1) / 2), points.length - 1];

  // O alvo é a faixa inteira da coluna, não só o que está pintado.
  function find(e: React.PointerEvent) {
    const box = plot.current!.getBoundingClientRect();
    setActive(Math.max(0, Math.min(points.length - 1, Math.floor(((e.clientX - box.left) / box.width) * points.length))));
  }
  function keys(e: React.KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") setActive(null);
    if (!move) return;
    e.preventDefault();
    setActive((i) => (i === null ? (move > 0 ? 0 : points.length - 1) : Math.max(0, Math.min(points.length - 1, i + move))));
  }

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 pt-10">
        <div ref={plot} tabIndex={0} role="group" aria-label={`${name}: ${total.toLocaleString("pt-BR")} no período. Use as setas para ver cada valor.`}
          onPointerDown={find} onPointerMove={find} onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }} onKeyDown={keys} onBlur={() => setActive(null)}
          className="relative h-36 touch-pan-y rounded-sm">
          {[0, 50, 100].map((y) => <span key={y} aria-hidden className={cn("absolute inset-x-0 h-px", y ? "bg-neutral-100" : "bg-neutral-300")} style={{ bottom: `${y}%` }} />)}
          <div aria-hidden className="absolute inset-0 flex items-end gap-0.5">
            {points.map((p, i) => (
              <span key={p.long} className="flex h-full min-w-0 flex-1 items-end justify-center">
                <span className={cn("animate-grow-y block w-full max-w-6 origin-bottom rounded-t bg-chart transition-opacity duration-150", active !== null && active !== i && "opacity-35")}
                  style={{ height: `${(p.value / max) * 100}%`, animationDelay: `${150 + i * Math.min(25, 400 / points.length)}ms` }} />
              </span>
            ))}
          </div>
          {!total && !shown && <p className="absolute inset-0 grid place-items-center text-sm text-neutral-600"><span className="bg-white px-2">Nada no período</span></p>}
          {shown && active !== null && (
            <div role="status" className="pointer-events-none absolute bottom-full mb-2 whitespace-nowrap rounded-lg bg-navy-950 px-2.5 py-1.5 text-xs text-navy-200 shadow-lg"
              style={{ left: `${((active + 0.5) / points.length) * 100}%`, transform: `translateX(-${((active + 0.5) / points.length) * 100}%)` }}>
              <strong className="mr-1.5 text-sm font-semibold text-white">{shown.value.toLocaleString("pt-BR")}</strong>{shown.long}
            </div>
          )}
        </div>
        <div aria-hidden className="relative w-7 text-right text-xs tabular-nums text-neutral-500">
          {[[max, 0], [max / 2, 50], [0, 100]].map(([v, top]) => <span key={top} className="absolute right-0 -translate-y-1/2" style={{ top: `${top}%` }}>{v!.toLocaleString("pt-BR")}</span>)}
        </div>
        <div aria-hidden className="mt-2 flex justify-between text-xs text-neutral-500">{ticks.map((i) => <span key={i}>{points[i]!.label}</span>)}</div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer text-neutral-600 hover:text-navy-950">Ver números</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">{name}</caption>
          <tbody>
            {points.map((p) => (
              <tr key={p.long} className="border-t border-neutral-100"><th scope="row" className="py-1.5 text-left font-normal text-neutral-600">{p.long}</th><td className="py-1.5 text-right tabular-nums text-neutral-900">{p.value.toLocaleString("pt-BR")}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
