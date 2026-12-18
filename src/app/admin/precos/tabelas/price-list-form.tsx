"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, Input } from "@/components/ui";
import { Checkbox, FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { decimalInput } from "@/lib/validation/catalog";
import { addPriceListItemAction, savePriceListAction } from "../actions";

type PriceList = { id?: string; name: string; description: string | null; valid_from: string | null; valid_to: string | null; active: boolean };

export function PriceListForm({ list }: { list?: PriceList }) {
  const [state, action] = useActionState<ActionState, FormData>(savePriceListAction, {});
  const e = state.errors ?? {};
  const l = list ?? { name: "", description: "", valid_from: null, valid_to: null, active: true };
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.5fr_160px_160px]">
      {list?.id && <input type="hidden" name="id" value={list.id} />}
      <Field label="Nome" htmlFor="pl-name" error={e.name}><Input id="pl-name" name="name" defaultValue={l.name} required maxLength={80} /></Field>
      <Field label="Descrição" htmlFor="pl-desc" error={e.description}><Input id="pl-desc" name="description" defaultValue={l.description ?? ""} maxLength={300} /></Field>
      <Field label="Vigência a partir de" htmlFor="pl-from" error={e.valid_from}><Input id="pl-from" name="valid_from" type="date" defaultValue={l.valid_from ?? ""} /></Field>
      <Field label="Até" htmlFor="pl-to" error={e.valid_to}><Input id="pl-to" name="valid_to" type="date" defaultValue={l.valid_to ?? ""} /></Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
        <Checkbox name="active" label="Ativa" defaultChecked={l.active} />
        <SubmitButton size="sm">{list?.id ? "Salvar" : "Criar tabela"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function PriceListItemForm({ listId, defaults }: { listId: string; defaults?: { sku: string; price: number } }) {
  const [state, action] = useActionState<ActionState, FormData>(addPriceListItemAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="price_list_id" value={listId} />
      <Field label="SKU" htmlFor="pli-sku" error={e.sku}>
        <Input id="pli-sku" name="sku" defaultValue={defaults?.sku} required className="w-44 uppercase" />
      </Field>
      <Field label="Preço nesta tabela (R$)" htmlFor="pli-price" error={e.price}>
        <Input id="pli-price" name="price" inputMode="decimal" defaultValue={decimalInput(defaults?.price)} required className="w-44" />
      </Field>
      <SubmitButton size="md" variant="secondary">Adicionar / atualizar</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
