"use client";

import { useActionState } from "react";
import { Field, Input } from "@/components/ui";
import { Checkbox, FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { decimalInput } from "@/lib/validation/catalog";
import { saveTierAction } from "./actions";

export type Tier = {
  id: string; code: string; name: string; description: string | null; discount_percent: number;
  min_order_amount: number | null; payment_terms_days: number; free_shipping_threshold: number | null; active: boolean;
};

export function TierForm({ tier, customers }: { tier: Tier; customers: number }) {
  const [state, action] = useActionState<ActionState, FormData>(saveTierAction, {});
  const e = state.errors ?? {};
  const id = (f: string) => `${f}-${tier.code}`;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={tier.id} />
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-navy-950">{tier.name}</h3>
        <span className="text-xs text-neutral-500">{customers} {customers === 1 ? "cliente" : "clientes"}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome" htmlFor={id("name")} error={e.name}><Input id={id("name")} name="name" defaultValue={tier.name} maxLength={40} /></Field>
        <Field label="Desconto (%)" htmlFor={id("disc")} error={e.discount_percent}>
          <Input id={id("disc")} name="discount_percent" inputMode="decimal" defaultValue={decimalInput(tier.discount_percent)} />
        </Field>
        <Field label="Pedido mínimo (R$)" htmlFor={id("min")} error={e.min_order_amount} hint="Vazio = mínimo geral">
          <Input id={id("min")} name="min_order_amount" inputMode="decimal" defaultValue={decimalInput(tier.min_order_amount)} />
        </Field>
        <Field label="Prazo (dias)" htmlFor={id("terms")} error={e.payment_terms_days} hint="0 = à vista">
          <Input id={id("terms")} name="payment_terms_days" type="number" min={0} defaultValue={tier.payment_terms_days} />
        </Field>
        <Field label="Frete grátis acima de (R$)" htmlFor={id("ship")} error={e.free_shipping_threshold} className="col-span-2">
          <Input id={id("ship")} name="free_shipping_threshold" inputMode="decimal" defaultValue={decimalInput(tier.free_shipping_threshold)} />
        </Field>
        <Field label="Descrição" htmlFor={id("desc")} error={e.description} className="col-span-2">
          <Input id={id("desc")} name="description" defaultValue={tier.description ?? ""} maxLength={200} />
        </Field>
      </div>
      <Checkbox name="active" label="Nível ativo" defaultChecked={tier.active} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton size="sm">Salvar</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
