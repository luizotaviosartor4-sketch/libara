"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { Alert, Button, Card, Field, inputClass } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/actions/result";
import { cn, formatDate } from "@/lib/utils/format";
import { CRITERIA } from "@/lib/validation/suppliers";
import { saveEvaluationAction } from "../actions";
import { Score } from "../score";

export type Evaluation = { id: string; comment: string | null; at: string; who: string; quality: number; delivery: number; price: number; service: number };

export function Evaluations({ supplierId, name, items, score, canWrite }: { supplierId: string; name: string; items: Evaluation[]; score: number | null; canWrite: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Avaliação</h2>
        {canWrite && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Avaliar</Button>}
      </div>
      <p className="mt-2"><Score score={score} count={items.length} /></p>
      {items.length > 0 && (
        <>
          <dl className="mt-4 space-y-3 text-sm">
            {CRITERIA.map(([key, label], i) => {
              const avg = items.reduce((n, e) => n + e[key], 0) / items.length;
              return (
                <div key={key}>
                  <div className="flex justify-between"><dt className="text-neutral-700">{label}</dt><dd className="font-medium tabular-nums text-navy-950">{avg.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</dd></div>
                  <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-r bg-accent-50"><div className="animate-grow-x h-full origin-left rounded-r bg-chart" style={{ width: `${(avg / 5) * 100}%`, animationDelay: `${200 + i * 70}ms` }} /></div>
                </div>
              );
            })}
          </dl>
          <ul className="mt-4 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
            {items.slice(0, 5).map((e) => (
              <li key={e.id} className="py-3">
                {e.comment && <p className="whitespace-pre-line break-words text-neutral-800">{e.comment}</p>}
                <p className="text-neutral-600">{((e.quality + e.delivery + e.price + e.service) / 4).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 5 · {formatDate(e.at)} · {e.who}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && <EvaluationSheet supplierId={supplierId} name={name} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function EvaluationSheet({ supplierId, name, onClose }: { supplierId: string; name: string; onClose: () => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveEvaluationAction, {});
  const err = state.fields ?? {};
  useEffect(() => { if (state.ok) onClose(); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Sheet title="Avaliar fornecedor" subtitle={name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="supplier_id" value={supplierId} />
        {CRITERIA.map(([key, label]) => <StarField key={key} name={key} label={label} error={err[key]} />)}
        <Field label="Comentário" htmlFor="comment" error={err.comment} hint="Opcional.">
          <textarea id="comment" name="comment" rows={2} maxLength={1000} placeholder="Entregou antes do prazo" className={inputClass} />
        </Field>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Salvar avaliação"}</Button>
      </form>
    </Sheet>
  );
}

/** Notas de 1 a 5 como botões de opção: funcionam com toque, setas do teclado e leitor de tela. */
function StarField({ name, label, error }: { name: string; label: string; error?: string }) {
  const [value, setValue] = useState(0);
  return (
    <fieldset>
      <div className="flex items-center justify-between gap-3">
        <legend className="float-left text-sm font-medium text-neutral-700">{label}</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded-lg p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-accent-500">
              <input type="radio" name={name} value={n} checked={value === n} onChange={() => setValue(n)} className="sr-only" aria-label={`${label}: ${n} de 5`} />
              <Star key={String(n <= value)} aria-hidden style={{ animationDelay: `${n * 35}ms` }}
                className={cn("h-7 w-7 transition active:scale-90", n <= value ? "animate-pop fill-amber-400 text-amber-500" : "text-neutral-400")} />
            </label>
          ))}
        </div>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </fieldset>
  );
}
