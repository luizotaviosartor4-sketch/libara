"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, Input, Select } from "@/components/ui";
import { FormMessage, Textarea, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { decimalInput } from "@/lib/validation/catalog";
import { addNoteAction, inviteBuyerAction, saveCommercialAction } from "../actions";

type Opt = { id: string; name: string };

export function CommercialForm({ customerId, values, tiers, priceLists, sellers, disabled }: {
  customerId: string;
  values: { tier_id: string | null; price_list_id: string | null; assigned_seller_id: string | null; credit_limit: number };
  tiers: Opt[]; priceLists: Opt[]; sellers: Opt[]; disabled?: boolean;
}) {
  const [state, action] = useActionState<ActionState, FormData>(saveCommercialAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="customer_id" value={customerId} />
      <fieldset disabled={disabled} className="space-y-4">
        <Field label="Nível" htmlFor="tier_id" error={e.tier_id}>
          <Select id="tier_id" name="tier_id" defaultValue={values.tier_id ?? ""}>
            <option value="">Sem nível</option>
            {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field label="Tabela de preço" htmlFor="price_list_id" error={e.price_list_id} hint="Vazio = preço de tabela do produto">
          <Select id="price_list_id" name="price_list_id" defaultValue={values.price_list_id ?? ""}>
            <option value="">Padrão</option>
            {priceLists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Vendedor responsável" htmlFor="assigned_seller_id" error={e.assigned_seller_id}>
          <Select id="assigned_seller_id" name="assigned_seller_id" defaultValue={values.assigned_seller_id ?? ""}>
            <option value="">Nenhum</option>
            {sellers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Limite de crédito (R$)" htmlFor="credit_limit" error={e.credit_limit}>
          <Input id="credit_limit" name="credit_limit" inputMode="decimal" defaultValue={decimalInput(values.credit_limit)} />
        </Field>
        {!disabled && (
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton size="sm">Salvar condições</SubmitButton>
            <FormMessage state={state} />
          </div>
        )}
      </fieldset>
    </form>
  );
}

export function NoteForm({ customerId }: { customerId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(addNoteAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="customer_id" value={customerId} />
      <label htmlFor="note" className="sr-only">Nova anotação</label>
      <Textarea id="note" name="note" rows={2} maxLength={2000} placeholder="Anotação interna (o cliente não vê)" className="min-h-16" required />
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" variant="secondary">Adicionar anotação</SubmitButton>
        <FormMessage state={state.errors?.note ? { error: state.errors.note } : state} />
      </div>
    </form>
  );
}

export function InviteBuyerForm({ customerId }: { customerId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(inviteBuyerAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="grid gap-3 border-t border-neutral-100 pt-4 sm:grid-cols-3">
      <input type="hidden" name="customer_id" value={customerId} />
      <Field label="Nome" htmlFor="buyer-name" error={e.full_name}><Input id="buyer-name" name="full_name" required maxLength={120} /></Field>
      <Field label="E-mail" htmlFor="buyer-email" error={e.email}><Input id="buyer-email" name="email" type="email" required /></Field>
      <Field label="Telefone" htmlFor="buyer-phone" error={e.phone}><Input id="buyer-phone" name="phone" inputMode="tel" placeholder="(00) 00000-0000" /></Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <SubmitButton size="sm" variant="secondary" pendingText="Enviando convite…">Convidar comprador</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
