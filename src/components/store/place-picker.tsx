"use client";

import { useState } from "react";
import { MapPin, Plus, Store } from "lucide-react";
import { AddressSheet } from "@/components/store/address-sheet";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils/format";

export type Place = { id: string; label: string; lines: string[] };
export const PICKUP = "retirar";

/** Onde receber: um endereço da empresa, um novo, ou retirar na LIBARA. */
export function PlacePicker({ addresses, recipient, value, onChange }: { addresses: Place[]; recipient: string; value: string; onChange: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const option = (id: string, icon: React.ReactNode, title: string, lines: string[]) => (
    <label key={id} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 text-sm ring-1 ring-inset transition duration-200 active:scale-[0.99]", value === id ? "bg-accent-50 ring-2 ring-accent-600" : "bg-white ring-neutral-200 hover:bg-neutral-50")}>
      <input type="radio" name="entrega" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
      <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl transition", value === id ? "bg-navy-950 text-accent-500" : "bg-neutral-100 text-neutral-700")}>{icon}</span>
      <span className="min-w-0 break-words"><span className="block font-medium text-navy-950">{title}</span>{lines.map((l) => <span key={l} className="block text-neutral-600">{l}</span>)}</span>
    </label>
  );
  return (
    <>
      <div role="radiogroup" aria-label="Onde receber" className="space-y-2.5">
        {addresses.map((a) => option(a.id, <MapPin className="h-[1.125rem] w-[1.125rem]" />, a.lines[0] ?? a.label, a.lines.slice(1)))}
        {option(PICKUP, <Store className="h-[1.125rem] w-[1.125rem]" />, "Vou retirar na LIBARA", ["A equipe combina o dia com você"])}
      </div>
      <Button type="button" variant="outline" className="w-full" onClick={() => setAdding(true)}><Plus aria-hidden className="h-4 w-4" />Outro endereço</Button>
      {adding && <AddressSheet recipient={recipient} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); onChange(id); }} />}
    </>
  );
}
