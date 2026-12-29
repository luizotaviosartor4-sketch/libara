"use client";

import { useId, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { RollingNumber } from "@/components/ui";
import { niceMax, smoothPath, type Change } from "@/lib/crm/dashboard";
import { shortBRL } from "@/lib/orders";
import { cn, formatBRL } from "@/lib/utils/format";

export type Metric = { id: string; label: string; value: number; change: Change; points: number[]; before?: number[]; /** valores em reais */ money?: boolean };
export type Bucket = { label: string; long: string };

/**
 * Evolução no período: um indicador por vez, em área, com o período anterior ao fundo.
 * Passar o dedo, o mouse ou usar as setas do teclado mostra os dois valores; a tabela traz todos.
 */
export function EvolutionChart({ metrics, buckets, label = "Evolução no período" }: { metrics: Metric[]; buckets: Bucket[]; label?: string }) {
  const fill = useId();
  const plot = useRef<HTMLDivElement>(null);
  const [chosen, choose] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const m = metrics[chosen]!;
  const n = buckets.length;
  const exact = (v: number) => (m.money ? formatBRL(v) : v.toLocaleString("pt-BR"));
  const axis = (v: number) => (m.money ? shortBRL(v).replace("R$ ", "") : v.toLocaleString("pt-BR"));
  const max = niceMax(Math.max(...m.points, ...(m.before ?? [])));
  const compares = Boolean(m.before?.some(Boolean));
  const empty = !m.points.some(Boolean) && !compares;
  const line = smoothPath(m.points, max);
  const back = smoothPath(m.before ?? m.points.map(() => 0), max);
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => (v / max) * 100;
  // Rótulos do eixo: sempre o primeiro e o último; no celular, menos.
  const ticks = [...new Set([0, 1, 2, 3, 4].map((k) => Math.round((k / 4) * (n - 1))))];
  const focus = active ?? n - 1;

  // Vale o ponto mais próximo do dedo, não só a linha pintada.
  function find(e: React.PointerEvent) {
    const box = plot.current!.getBoundingClientRect();
    setActive(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / box.width) * (n - 1)))));
  }
  function keys(e: React.KeyboardEvent) {
    const next = { ArrowLeft: focus - 1, ArrowRight: focus + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === "Escape") setActive(null);
    if (next === undefined) return;
    e.preventDefault();
    setActive(active === null && e.key === "ArrowRight" ? 0 : Math.max(0, Math.min(n - 1, next)));
  }

  return (
    <section aria-label={label} className="brand-surface overflow-hidden rounded-3xl text-white shadow-card">
      <div className="relative grid border-b border-white/10" style={{ gridTemplateColumns: `repeat(${metrics.length}, minmax(0, 1fr))` }}>
        {metrics.map((k, i) => (
          <button key={k.id} type="button" aria-pressed={i === chosen} onClick={() => { choose(i); setActive(null); }}
            className={cn("min-w-0 px-2.5 pb-4 pt-4 text-left outline-offset-[-4px] transition-colors sm:px-6 sm:pt-5", i > 0 && "border-l border-white/10", i === chosen ? "bg-white/[0.06]" : "hover:bg-white/[0.04]")}>
            <span className={cn("block whitespace-nowrap text-xs leading-4 tracking-tight transition-colors sm:text-sm sm:tracking-normal", i === chosen ? "text-white" : "text-navy-200")}>{k.label}</span>
            <span className="mt-1.5 flex flex-col items-start gap-x-2.5 gap-y-1.5 sm:flex-row sm:flex-wrap sm:items-center">
              <span className="text-2xl font-semibold tracking-tight sm:text-4xl"><RollingNumber value={k.value} format={k.money ? shortBRL : undefined} /></span>
              <Delta change={k.change} />
            </span>
          </button>
        ))}
        <span aria-hidden className="absolute bottom-[-1px] left-0 h-0.5 bg-accent-500 transition-transform duration-500 ease-spring"
          style={{ width: `${100 / metrics.length}%`, transform: `translateX(${chosen * 100}%)` }} />
      </div>

      <div className="px-4 pb-4 pt-5 sm:px-6 sm:pb-6">
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-navy-200">
          <li className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 rounded-full bg-accent-500" />Este período</li>
          {m.before && <li className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 rounded-full bg-navy-400" />{compares ? "Período anterior" : "Período anterior: nada registrado"}</li>}
        </ul>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
          <div ref={plot} tabIndex={0} role="group" aria-label={`${m.label}: ${exact(m.value)} no período. Use as setas para ver cada valor.`}
            onPointerDown={find} onPointerMove={find} onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }} onKeyDown={keys} onBlur={() => setActive(null)}
            className="relative h-48 cursor-crosshair touch-pan-y rounded-sm sm:h-64">
            {[0, 50, 100].map((g) => <span key={g} aria-hidden className={cn("absolute inset-x-0 h-px", g ? "bg-white/[0.07]" : "bg-white/20")} style={{ bottom: `${g}%` }} />)}
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="animate-reveal absolute inset-0 h-full w-full overflow-visible">
              <defs>
                <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--color-accent-500)" stopOpacity="0.28" />
                  <stop offset="1" stopColor="var(--color-accent-500)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* O caminho também vai no CSS: onde o navegador permite, a curva se transforma ao trocar de indicador. */}
              {m.before && compares && <path d={back} style={morph(back)} fill="none" stroke="var(--color-navy-400)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="chart-morph" />}
              <path d={`${line}L100,100L0,100Z`} style={morph(`${line}L100,100L0,100Z`)} fill={`url(#${fill})`} className="chart-morph" />
              <path d={line} style={morph(line)} fill="none" stroke="var(--color-accent-500)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="chart-morph" />
            </svg>
            {active !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-white/30" style={{ left: `${x(active)}%` }} />}
            {active !== null && compares && <Dot x={x(active)} y={y(m.before![active]!)} className="bg-navy-300" />}
            {!empty && <Dot x={x(focus)} y={y(m.points[focus]!)} className={cn("bg-accent-500", active === null && "animate-pop [animation-delay:900ms]")} />}
            {empty && active === null && <p className="absolute inset-0 grid place-items-center text-sm text-navy-200">Nada registrado no período</p>}
            {active !== null && (
              <div role="status" className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-xs text-neutral-600 shadow-xl"
                style={{ left: `${x(active)}%`, transform: `translateX(-${x(active)}%)` }}>
                <p>{buckets[active]!.long}</p>
                <p className="mt-1 flex items-center gap-2"><span aria-hidden className="h-0.5 w-3 rounded-full bg-chart" /><strong className="text-sm font-semibold text-navy-950">{exact(m.points[active]!)}</strong>Este período</p>
                {compares && <p className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-3 rounded-full bg-navy-300" /><strong className="text-sm font-semibold text-navy-950">{exact(m.before![active]!)}</strong>Anterior</p>}
              </div>
            )}
          </div>
          <div aria-hidden className="relative min-w-5 text-right text-xs tabular-nums text-navy-300">
            {[max, max / 2, 0].map((v, i) => <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>{axis(v)}</span>)}
            <span className="invisible">{axis(max)}</span>
          </div>
          <div aria-hidden className="relative mt-3 h-4 text-xs text-navy-300">
            {ticks.map((t, i) => (
              <span key={t} className={cn("absolute whitespace-nowrap", i % 2 === 1 && "hidden sm:block")} style={{ left: `${x(t)}%`, transform: `translateX(-${x(t)}%)` }}>{buckets[t]!.label}</span>
            ))}
          </div>
        </div>
        <details className="group mt-4 text-sm">
          <summary className="hit w-fit cursor-pointer text-navy-200 transition-colors hover:text-white">Ver números</summary>
          <div className="mt-2 max-h-72 overflow-y-auto">
            <table className="w-full">
              <caption className="sr-only">{m.label}</caption>
              <thead><tr className="text-navy-200"><th scope="col" className="py-1.5 text-left font-normal">Data</th><th scope="col" className="py-1.5 text-right font-normal">Este período</th>{m.before && <th scope="col" className="py-1.5 pl-3 text-right font-normal">Anterior</th>}</tr></thead>
              <tbody>
                {buckets.map((b, i) => (
                  <tr key={b.long} className="border-t border-white/10"><th scope="row" className="py-1.5 text-left font-normal text-navy-200">{b.long}</th>
                    <td data-now className="py-1.5 text-right tabular-nums">{exact(m.points[i]!)}</td>
                    {m.before && <td data-before className="py-1.5 pl-3 text-right tabular-nums text-navy-200">{exact(m.before[i]!)}</td>}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  );
}

const morph = (d: string) => ({ d: `path("${d}")` }) as React.CSSProperties;

function Dot({ x, y, className }: { x: number; y: number; className?: string }) {
  return <span aria-hidden className={cn("pointer-events-none absolute -mb-1.5 -ml-1.5 h-3 w-3 rounded-full ring-2 ring-navy-950", className)} style={{ left: `${x}%`, bottom: `${y}%` }} />;
}

/** Seta e sinal junto da cor: o sentido não depende só da cor. */
function Delta({ change: { text, tone } }: { change: Change }) {
  const Icon = tone === "up" ? ArrowUpRight : tone === "down" ? ArrowDownRight : Minus;
  return (
    <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap rounded-full py-0.5 pl-1 pr-2 text-xs font-medium",
      tone === "up" ? "bg-accent-500/15 text-accent-400" : tone === "down" ? "bg-red-500/20 text-red-300" : "bg-white/10 text-navy-200")}>
      <Icon aria-hidden className="h-3.5 w-3.5" />{text}<span className="sr-only"> em relação ao período anterior</span>
    </span>
  );
}
