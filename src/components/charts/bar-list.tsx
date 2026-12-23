import Link from "next/link";

export type Bar = { key: string; name: string; value: number; href?: string };

/** Barras horizontais de uma série: o nome e o número ficam sempre escritos. */
export function BarList({ bars, empty }: { bars: Bar[]; empty: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  if (!bars.some((b) => b.value)) return <p className="py-6 text-center text-sm text-neutral-600">{empty}</p>;
  return (
    <ul className="space-y-1">
      {bars.map((b, i) => {
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words text-neutral-800">{b.name}</span>
              <span className="font-semibold tabular-nums text-navy-950">{b.value.toLocaleString("pt-BR")}</span>
            </span>
            <span aria-hidden className="mt-1.5 block h-2.5">
              <span className="animate-grow-x block h-full min-w-0 origin-left rounded-r bg-chart" style={{ width: `${(b.value / max) * 100}%`, animationDelay: `${150 + i * 60}ms` }} />
            </span>
          </>
        );
        return (
          <li key={b.key}>
            {b.href ? <Link href={b.href} className="-mx-2 block rounded-xl px-2 py-2 transition hover:bg-neutral-50 active:scale-[0.99]">{body}</Link> : <div className="py-2">{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}
