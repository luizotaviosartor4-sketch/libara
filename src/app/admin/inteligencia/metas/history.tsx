import { niceMax } from "@/lib/crm/dashboard";
import { monthName, type GoalsIntel } from "@/lib/intel";
import { shortBRL } from "@/lib/orders";
import { formatBRL } from "@/lib/utils/format";

/** Seis meses: coluna é o vendido, o traço é a meta. A tabela abaixo traz os valores exatos. */
export function GoalHistory({ months }: { months: GoalsIntel["history"] }) {
  const max = niceMax(Math.max(...months.map((m) => Math.max(m.sold, m.target ?? 0)), 1));
  const y = (v: number) => `${(v / max) * 100}%`;
  return (
    <figure>
      <div aria-hidden className="mt-7 grid h-40 grid-cols-6 gap-2 border-b border-neutral-300 sm:gap-5">
        {months.map((m, i) => (
          <div key={m.month} className="group relative">
            <span className="animate-grow-y absolute inset-x-1 bottom-0 block origin-bottom rounded-t bg-chart transition-opacity group-hover:opacity-80 sm:inset-x-4" style={{ height: y(m.sold), animationDelay: `${150 + i * 70}ms` }} />
            {m.target !== null && <span className="absolute inset-x-0 block h-0.5 rounded bg-navy-950 sm:inset-x-2" style={{ bottom: y(m.target) }} />}
            <span className="absolute inset-x-0 text-center text-[0.6875rem] font-medium tabular-nums text-navy-950" style={{ bottom: `calc(${y(Math.max(m.sold, m.target !== null && m.target - m.sold < max * 0.14 && m.target > m.sold ? m.target : 0))} + 4px)` }}>
              {m.sold > 0 ? shortBRL(m.sold).replace("R$ ", "") : ""}
            </span>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 grid grid-cols-6 gap-2 text-center text-xs text-neutral-600 sm:gap-5">{months.map((m) => <span key={m.month}>{monthName(m.month).slice(0, 3)}</span>)}</div>
      <figcaption className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-neutral-600">
        <span className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-chart" />Vendido, em reais</span>
        <span className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 rounded bg-navy-950" />Meta</span>
      </figcaption>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 font-medium text-navy-950">Ver os valores</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead><tr className="text-xs text-neutral-600"><th scope="col" className="pb-1.5 text-left font-normal">Mês</th><th scope="col" className="pb-1.5 text-right font-normal">Vendido</th><th scope="col" className="pb-1.5 text-right font-normal">Meta</th></tr></thead>
          <tbody>{months.map((m) => <tr key={m.month} className="border-t border-neutral-100"><th scope="row" className="py-2 text-left font-normal text-neutral-800">{monthName(m.month)}</th><td className="text-right font-medium text-navy-950">{formatBRL(m.sold)}</td><td className="text-right text-neutral-600">{m.target === null ? "sem meta" : formatBRL(m.target)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
