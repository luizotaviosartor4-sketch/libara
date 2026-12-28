"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { MOVABLE_STAGES, SUPPLIER_STAGES, type SupplierStage } from "@/lib/acquisition";
import type { ActionState } from "@/lib/actions/result";
import { convertSupplierLeadAction, moveSupplierLeadAction } from "../actions";

export function SupplierStageForm({ id, current }: { id: string; current: SupplierStage }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(moveSupplierLeadAction, {});
  const [selected, setSelected] = useState<string>(current);
  const err = state.fields ?? {}, losing = selected === "lost" && current !== "lost";
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Etapa do funil</h2>
      <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="id" value={id} />
        <Field label="Etapa" htmlFor="stage" error={err.stage}><Select id="stage" name="stage" value={selected} onChange={(e) => setSelected(e.target.value)}>{MOVABLE_STAGES.map((s) => <option key={s} value={s}>{SUPPLIER_STAGES[s].label}</option>)}</Select></Field>
        {losing ? <Field label="Motivo da perda" htmlFor="lost_reason" error={err.lost_reason}><Input id="lost_reason" name="lost_reason" maxLength={300} defaultValue={state.values?.lost_reason} placeholder="Já vendeu, preço alto, sem estoque…" /></Field> : <input type="hidden" name="lost_reason" value="" />}
        <Button variant="outline" disabled={pending || selected === current}>{pending ? "Salvando…" : "Mudar etapa"}</Button>
      </form>
    </Card>
  );
}

export function ConvertButton({ id, name, document, products, canLot }: { id: string; name: string; document: string; products: string | null; canLot: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(convertSupplierLeadAction, {});
  const err = state.fields ?? {}, v = state.values;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>Transformar em fornecedor</Button>
      {open && (
        <Sheet title="Transformar em fornecedor" subtitle={name} onClose={() => setOpen(false)}>
          <form onSubmit={submit} noValidate className="space-y-4 text-neutral-900">
            {state.error && <Alert tone="error">{state.error}</Alert>}
            <input type="hidden" name="id" value={id} />
            <Field label="Razão social ou nome da empresa" htmlFor="legal_name" error={err.legal_name}><Input id="legal_name" name="legal_name" maxLength={200} defaultValue={v?.legal_name ?? name} aria-invalid={Boolean(err.legal_name)} /></Field>
            <Field label="CNPJ" htmlFor="convert-document" error={err.document} hint="Se já houver um fornecedor com este CNPJ, os dois são ligados."><Input id="convert-document" name="document" inputMode="numeric" defaultValue={v?.document ?? document} aria-invalid={Boolean(err.document)} /></Field>
            {canLot && products && (
              <label className="flex items-start gap-3 text-sm leading-relaxed text-neutral-800"><input type="checkbox" name="lot" defaultChecked={v ? v.lot === "on" : true} className="mt-0.5 h-5 w-5 shrink-0 accent-navy-950" /><span>Criar também um lote em rascunho com o estoque informado. Nada é publicado agora.</span></label>
            )}
            <Button size="lg" disabled={pending} className="w-full">{pending ? "Salvando…" : "Confirmar"}</Button>
          </form>
        </Sheet>
      )}
    </>
  );
}
