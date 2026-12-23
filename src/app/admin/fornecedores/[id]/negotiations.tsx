"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { Handshake, Plus } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { isoToLocalDateTime } from "@/lib/crm/leads";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { NEGOTIATION_LABEL, NEGOTIATION_STATUSES, type NegotiationStatus } from "@/lib/validation/suppliers";
import { NextContact } from "../../aquisicao/badges";
import { saveNegotiationAction } from "../actions";

export type Negotiation = { id: string; subject: string; status: NegotiationStatus; terms: string | null; value: number | null; next: string | null; at: string; who: string };
const TONE = { open: "amber", agreed: "green", lost: "neutral" } as const;

export function Negotiations({ supplierId, name, items, canWrite }: { supplierId: string; name: string; items: Negotiation[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<Negotiation | "new" | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Histórico de negociações</h2>
        {canWrite && <Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus aria-hidden className="h-4 w-4" /> Nova</Button>}
      </div>
      {items.length ? (
        <ol className="mt-4 space-y-3">
          {items.map((n) => (
            <li key={n.id} className="animate-enter rounded-2xl bg-neutral-50 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words font-medium text-navy-950">{n.subject}</p>
                <span className="shrink-0"><Badge tone={TONE[n.status]}>{NEGOTIATION_LABEL[n.status]}</Badge></span>
              </div>
              {n.value !== null && <p className="mt-0.5 font-medium text-neutral-900">{formatBRL(n.value)}</p>}
              {n.terms && <p className="mt-1.5 whitespace-pre-line break-words leading-relaxed text-neutral-700">{n.terms}</p>}
              {n.status === "open" && <p className="mt-2 text-neutral-600">Próximo retorno: <NextContact at={n.next} /></p>}
              <div className="mt-2 flex items-center justify-between gap-3 text-neutral-600">
                <span className="min-w-0 break-words">{formatDate(n.at)} · {n.who}</span>
                {canWrite && <button type="button" onClick={() => setEditing(n)} aria-label={`Editar negociação ${n.subject}`} className="-m-2 p-2 font-medium text-accent-700 hover:underline">Editar</button>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="flex items-center gap-3 py-4 text-sm text-neutral-600"><Handshake aria-hidden className="h-5 w-5 shrink-0 text-neutral-400" />Nenhuma negociação registrada com este fornecedor.</p>
      )}
      {editing && (
        <NegotiationSheet supplierId={supplierId} name={name} item={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); setNotice({ key: Date.now(), text }); }} />
      )}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}

function NegotiationSheet({ supplierId, name, item, onClose, onSaved }: { supplierId: string; name: string; item: Negotiation | null; onClose: () => void; onSaved: (text: string) => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNegotiationAction, {});
  const [status, setStatus] = useState<NegotiationStatus>(item?.status ?? "open");
  const err = state.fields ?? {};
  useEffect(() => { if (state.ok) onSaved(state.message!); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Sheet title={item ? "Negociação" : "Nova negociação"} subtitle={name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name={item ? "id" : "supplier_id"} value={item?.id ?? supplierId} />
        <Field label="O que está em negociação" htmlFor="subject" error={err.subject}>
          <Input id="subject" name="subject" autoFocus={!item} maxLength={200} defaultValue={item?.subject} placeholder="Desconto para 100 caixas" aria-invalid={Boolean(err.subject)} />
        </Field>
        <Field label="Condições combinadas" htmlFor="terms" error={err.terms}>
          <textarea id="terms" name="terms" rows={3} maxLength={2000} defaultValue={item?.terms ?? ""} placeholder="8% à vista, frete por conta dele" className={inputClass} />
        </Field>
        <Field label="Valor (R$)" htmlFor="estimated_value" error={err.estimated_value} hint="Opcional.">
          <Input id="estimated_value" name="estimated_value" inputMode="decimal" placeholder="5.000,00" aria-invalid={Boolean(err.estimated_value)}
            defaultValue={item?.value == null ? "" : Number(item.value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} />
        </Field>
        <Field label="Situação" htmlFor="status" error={err.status}>
          <Select id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value as NegotiationStatus)}>
            {NEGOTIATION_STATUSES.map((s) => <option key={s} value={s}>{NEGOTIATION_LABEL[s]}</option>)}
          </Select>
        </Field>
        {status === "open" && (
          <Field label="Próximo retorno" htmlFor="next_action_at" error={err.next_action_at} hint="Opcional. Horário de Brasília.">
            <Input id="next_action_at" name="next_action_at" type="datetime-local" defaultValue={item?.next ? isoToLocalDateTime(item.next) : ""} aria-invalid={Boolean(err.next_action_at)} />
          </Field>
        )}
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : item ? "Salvar" : "Registrar negociação"}</Button>
      </form>
    </Sheet>
  );
}
