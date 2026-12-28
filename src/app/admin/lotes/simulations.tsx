"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { cn, formatBRL, formatDateTime } from "@/lib/utils/format";
import { deleteSimulationAction } from "./actions";

export type Simulation = { id: string; title: string; at: string; who: string; mine: boolean; result: number; roi: number | null; lot?: string };

export function Simulations({ items, empty, current }: { items: Simulation[]; empty: string; current?: string }) {
  const [asking, setAsking] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  function remove(id: string) {
    start(async () => {
      const r = await deleteSimulationAction(id).catch((): ActionState => ({ error: "Sem conexão. Nada foi apagado." }));
      start(() => { setAsking(""); setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }); });
    });
  }
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Simulações salvas</h2>
      {!items.length ? <p className="mt-2 text-sm text-neutral-600">{empty}</p> : (
        <ul className="mt-2 divide-y divide-neutral-100 text-sm">
          {items.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex items-start gap-2">
                <Link href={`/admin/lotes/calculadora?simulacao=${s.id}`} aria-current={s.id === current ? "true" : undefined} className="group min-w-0 flex-1">
                  <span className="block break-words font-medium text-navy-950 group-hover:underline">{s.title}{s.id === current && <span className="font-normal text-neutral-600"> (aberta)</span>}</span>
                  <span className="block text-neutral-600">{[s.lot, s.who, formatDateTime(s.at)].filter(Boolean).join(" · ")}</span>
                  <span className={cn("block tabular-nums", s.result < 0 ? "text-red-700" : "text-neutral-900")}>Resultado simulado: {formatBRL(s.result)}{s.roi !== null && ` (${s.roi.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`}</span>
                </Link>
                {s.mine && <button type="button" disabled={pending} onClick={() => setAsking(s.id)} aria-label={`Apagar ${s.title}`} className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100"><Trash2 aria-hidden className="h-4 w-4" /></button>}
              </div>
              {asking === s.id && (
                <div className="animate-enter mt-2 flex flex-wrap items-center gap-2 text-neutral-700">
                  <span className="mr-auto">Apagar esta simulação?</span>
                  <Button size="sm" variant="danger" disabled={pending} onClick={() => remove(s.id)}>{pending ? "Apagando…" : "Apagar"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setAsking("")}>Cancelar</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}
