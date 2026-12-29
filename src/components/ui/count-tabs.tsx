import Link from "next/link";
import { cn } from "@/lib/utils/format";

export type CountTab = { label: string; value: number; href: string; on: boolean; /** pede atitude quando não é zero */ alert?: boolean };

/** Números que também filtram a lista, em uma linha só. */
export function CountTabs({ label, tabs }: { label: string; tabs: CountTab[] }) {
  return (
    <nav aria-label={label} className="lift grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-neutral-200/80 bg-white p-1.5 shadow-card lg:max-w-2xl">
      {tabs.map((t) => (
        <Link key={t.label} href={t.href} scroll={false} aria-current={t.on ? "page" : undefined}
          className={cn("rounded-xl px-1 py-2.5 text-center transition active:scale-95", t.on ? "bg-navy-950 text-white" : "text-navy-950 hover:bg-neutral-100")}>
          <span className={cn("block text-xl font-semibold leading-6 tabular-nums", t.alert && t.value > 0 && (t.on ? "text-accent-500" : "text-red-700"))}>{t.value.toLocaleString("pt-BR")}</span>
          <span className={cn("mt-0.5 block text-xs leading-tight", t.on ? "text-navy-100" : "text-neutral-600")}>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
