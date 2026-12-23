"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import type { Option } from "../aquisicao/options";
import { cn } from "@/lib/utils/format";

/** Filtro que aplica ao escolher, mantendo os demais. "light": sobre fundo claro. "all" vazio: sem opção em branco. */
export function FilterSelect({ path, name, label, all, value, options, light }: {
  path: string; name: string; label: string; all?: string; value: string; options: Option[]; light?: boolean;
}) {
  const router = useRouter();
  const current = useSearchParams();
  const [pending, start] = useTransition();
  const [shown, show] = useOptimistic(value);

  function change(next: string) {
    const params = new URLSearchParams(current);
    if (next) params.set(name, next); else params.delete(name);
    params.delete("pagina"); // outro filtro, outra lista: volta ao começo
    start(() => { show(next); router.replace(`${path}?${params}`, { scroll: false }); });
  }
  return (
    <label className={cn("relative block rounded-2xl ring-1 ring-inset transition focus-within:ring-2 focus-within:ring-accent-500",
      light ? (shown && all ? "bg-accent-50 ring-accent-600" : "bg-white ring-neutral-300")
        : shown ? "bg-accent-500/15 ring-accent-500/60" : "bg-white/10 ring-white/15", pending && "opacity-70")}>
      <span className={cn("pointer-events-none absolute left-4 top-1.5 text-xs", light ? "text-neutral-600" : "text-navy-200")}>{label}</span>
      <select value={shown} onChange={(e) => change(e.target.value)}
        className={cn("h-12 w-full appearance-none truncate bg-transparent pb-0 pl-4 pr-9 pt-4 text-sm font-medium outline-none [&>option]:bg-white [&>option]:text-neutral-900", light ? "text-navy-950" : "text-white")}>
        {all && <option value="">{all}</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute inset-y-0 right-3 my-auto h-4 w-4 text-neutral-400" />
    </label>
  );
}
