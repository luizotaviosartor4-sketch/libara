"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { filterParams, SORTS, type Sort, type StoreFilters } from "@/lib/store";
import { cn } from "@/lib/utils/format";

type Brand = { slug: string; name: string };
/** Ordem e filtros da vitrine, em uma janela com opções grandes. */
export function FilterSheet({ value, base, brands, prices, buyer }: {
  value: StoreFilters; /** busca e categoria, que continuam valendo */ base: Record<string, string>; brands: Brand[]; /** quem olha vê preços */ prices: boolean; buyer: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(value);
  const on = Object.keys(filterParams(value)).length;
  const go = (next: StoreFilters) => { setOpen(false); router.push(`/loja?${new URLSearchParams({ ...base, ...filterParams(next) })}`, { scroll: false }); };
  const pill = (active: boolean) => cn("flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition duration-200 active:scale-95", active ? "bg-navy-950 text-white ring-navy-950" : "bg-white text-neutral-800 ring-neutral-300");
  const flags = [["estoque", "Só com estoque", true], ["oferta", "Em oferta", buyer], ["favoritos", "Meus favoritos", buyer]] as const;
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => { setF(value); setOpen(true); }}
        className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-navy-950 shadow-sm ring-1 ring-inset ring-neutral-200 transition hover:bg-neutral-100 active:scale-95">
        <SlidersHorizontal aria-hidden className="h-4 w-4 text-accent-700" />Ordenar e filtrar
        {on > 0 && <span className="animate-pop grid h-5 min-w-5 place-items-center rounded-full bg-accent-500 px-1 text-xs font-semibold tabular-nums">{on}</span>}
      </button>
      {open && (
        <Sheet title="Ordenar e filtrar" onClose={() => setOpen(false)}>
          <fieldset>
            <legend className="text-sm font-medium text-neutral-700">Mostrar primeiro</legend>
            <div className="mt-1 divide-y divide-neutral-100">
              {(Object.keys(SORTS) as Sort[]).filter((s) => prices || !s.includes("preco")).map((s) => (
                <label key={s} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-[15px] text-navy-950 has-focus-visible:outline-2 has-focus-visible:outline-accent-500">
                  <input type="radio" name="ordem" value={s} checked={f.ordem === s} onChange={() => setF({ ...f, ordem: s })} className="sr-only" />
                  <span className={cn(f.ordem === s && "font-semibold")}>{SORTS[s]}</span>
                  {f.ordem === s && <Check aria-hidden className="animate-pop h-5 w-5 text-accent-700" />}
                </label>
              ))}
            </div>
          </fieldset>
          <div role="group" aria-label="Filtros" className="mt-4 flex flex-wrap gap-2">
            {flags.filter(([, , show]) => show).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={f[key]} onClick={() => setF({ ...f, [key]: !f[key] })} className={pill(f[key])}>{f[key] && <Check aria-hidden className="animate-pop -ml-1 h-4 w-4 text-accent-500" />}{label}</button>
            ))}
          </div>
          {brands.length > 0 && (
            <div role="group" aria-label="Marca" className="mt-5">
              <p aria-hidden className="text-sm font-medium text-neutral-700">Marca</p>
              <div className="mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto overscroll-contain py-0.5">
                {brands.map((b) => <button key={b.slug} type="button" aria-pressed={f.marca === b.slug} onClick={() => setF({ ...f, marca: f.marca === b.slug ? "" : b.slug })} className={pill(f.marca === b.slug)}>{b.name}</button>)}
              </div>
            </div>
          )}
          <div className="mt-6 flex gap-2.5">
            {(on > 0 || Object.keys(filterParams(f)).length > 0) && <Button type="button" size="lg" variant="outline" className="text-sm" onClick={() => go({ ordem: "", estoque: false, oferta: false, favoritos: false, marca: "" })}>Limpar</Button>}
            <Button type="button" size="lg" className="flex-1 text-sm" onClick={() => go(f)}>Ver produtos</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
