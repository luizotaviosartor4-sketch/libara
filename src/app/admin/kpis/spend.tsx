"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { monthName } from "@/lib/intel";
import { formatBRL } from "@/lib/utils/format";
import { addSpendAction, removeSpendAction } from "./actions";

export type Spend = { id: string; month: string; source: string; amount: number; note: string | null };

/** Gasto com captação do período: anotar e apagar. */
export function SpendCard({ list, months, sources, canEdit, about = "Anúncios, listas e ações para atrair lojas." }: { list: Spend[]; months: string[]; sources: string[]; canEdit: boolean; about?: string }) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState("");
  const [state, setState] = useState<ActionState>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, start] = useTransition();
  const err = state.fields ?? {};

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const r = await addSpendAction(data).catch((): ActionState => ({ error: "Sem conexão. O gasto não foi guardado." }));
      start(() => { if (r.ok) { setOpen(false); setState({}); setNotice({ key: Date.now(), text: r.message! }); } else setState(r); });
    });
  }
  function remove(id: string) {
    start(async () => {
      const r = await removeSpendAction(id).catch((): ActionState => ({ error: "Sem conexão. Nada foi apagado." }));
      start(() => { setAsked(""); setNotice({ key: Date.now(), text: r.error ?? r.message!, error: Boolean(r.error) }); });
    });
  }
  return (
    <div id="gasto" className="scroll-mt-24">
    <Card className="p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="font-semibold text-navy-950">Gasto com captação</h2><p className="text-sm text-neutral-600">{about}</p></div>
        {canEdit && <Button size="sm" variant="outline" className="shrink-0 whitespace-nowrap" onClick={() => { setState({}); setOpen(true); }}>Anotar gasto</Button>}
      </div>
      {!list.length ? <p className="mt-4 text-sm text-neutral-600">Nenhum gasto anotado no período.{canEdit ? " Anote para ver o custo por lead." : ""}</p> : (
        <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 text-sm">
          {list.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1"><p className="break-words font-medium text-neutral-900">{s.source}</p><p className="break-words text-xs text-neutral-600">{monthName(s.month, true)}{s.note && ` · ${s.note}`}</p></div>
                <span className="font-semibold tabular-nums text-navy-950">{formatBRL(s.amount)}</span>
                {canEdit && <button type="button" aria-label={`Apagar gasto de ${s.source}`} onClick={() => setAsked(s.id)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-neutral-600 hover:bg-neutral-100"><Trash2 aria-hidden className="h-4 w-4" /></button>}
              </div>
              {asked === s.id && <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-neutral-800">Apagar este gasto?</span><Button size="sm" variant="danger" disabled={pending} onClick={() => remove(s.id)}>Apagar</Button><Button size="sm" variant="ghost" onClick={() => setAsked("")}>Manter</Button></div>}
            </li>
          ))}
        </ul>
      )}
      {open && <Sheet onClose={() => setOpen(false)} title="Anotar gasto com captação">
        <form onSubmit={submit} noValidate className="space-y-4">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <Field label="Mês" htmlFor="month" error={err.month}><Select id="month" name="month" defaultValue={months[0]}>{months.map((m) => <option key={m} value={m}>{monthName(`${m}-01`, true)}</option>)}</Select></Field>
          <Field label="Origem dos leads" htmlFor="source" error={err.source} hint="Escreva igual à origem do lead para ver o custo por origem."><Input id="source" name="source" list="kpi-sources" autoComplete="off" aria-invalid={Boolean(err.source)} /></Field>
          <datalist id="kpi-sources">{sources.map((s) => <option key={s} value={s} />)}</datalist>
          <Field label="Valor gasto (R$)" htmlFor="amount" error={err.amount}><Input id="amount" name="amount" inputMode="decimal" placeholder="500,00" aria-invalid={Boolean(err.amount)} /></Field>
          <Field label="Observação (opcional)" htmlFor="note" error={err.note}><Input id="note" name="note" maxLength={300} /></Field>
          <Button size="lg" disabled={pending} className="w-full">{pending ? "Guardando…" : "Guardar"}</Button>
        </form>
      </Sheet>}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
    </div>
  );
}
