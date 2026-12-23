import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { share } from "@/lib/crm/dashboard";
import { cn } from "@/lib/utils/format";

export type Bar = { key: string; name: string; value: number; href?: string; /** texto no lugar do número, ex.: em reais */ text?: string; note?: string };

/** Participação de cada item no total: a trilha inteira vale 100%. Nome e números sempre escritos. */
export function BarList({ bars, empty, tone = "brand", total: whole }: { bars: Bar[]; empty: string; tone?: "brand" | "neutral"; /** quando a lista não traz tudo (ex.: os 6 maiores) */ total?: number }) {
  const total = whole ?? bars.reduce((n, b) => n + b.value, 0);
  const links = bars.some((b) => b.href);
  if (!total) return <p className="py-8 text-center text-sm text-neutral-600">{empty}</p>;
  return (
    <ul className="space-y-0.5">
      {bars.map((b, i) => {
        const body = (
          <>
            <span className="flex items-baseline gap-3 text-sm">
              <span className="min-w-0 flex-1 break-words text-neutral-800">{b.name}</span>
              <span className="font-semibold tabular-nums text-navy-950">{b.text ?? b.value.toLocaleString("pt-BR")}</span>
              <span className="w-9 text-right text-xs tabular-nums text-neutral-600">{share(b.value, total)}</span>
              {links && <ChevronRight aria-hidden className={cn("h-4 w-4 shrink-0 self-center text-neutral-400 transition-transform group-hover:translate-x-0.5", !b.href && "invisible")} />}
            </span>
            {b.note && <span className="block text-xs text-neutral-600">{b.note}</span>}
            <span aria-hidden className={cn("mt-2 block h-2 overflow-hidden rounded-r", tone === "brand" ? "bg-accent-50" : "bg-neutral-100")}>
              <span className={cn("animate-grow-x block h-full origin-left rounded-r", tone === "brand" ? "bg-chart" : "bg-navy-500")} style={{ width: `${(b.value / total) * 100}%`, animationDelay: `${200 + i * 70}ms` }} />
            </span>
          </>
        );
        return (
          <li key={b.key}>
            {b.href ? <Link href={b.href} className="group -mx-2.5 block rounded-xl px-2.5 py-2.5 transition hover:bg-neutral-50 active:scale-[0.99]">{body}</Link> : <div className="py-2.5">{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
