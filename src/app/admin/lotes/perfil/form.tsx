"use client";

import { startTransition, useActionState } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Chips } from "@/components/ui/chips";
import type { ActionState } from "@/lib/actions/result";
import { CONDITIONS } from "@/lib/lots";
import { CHANNELS } from "@/lib/match/match";
import { UF } from "@/lib/validation/uf";
import { saveBuyerAction } from "../match-actions";

type Initial = Record<"category_ids" | "conditions" | "states" | "channels", string[]> & Record<"budget" | "min_quantity" | "target_margin_pct" | "max_turnover_days" | "freight" | "payment_terms" | "notes", string> & { looking: boolean };

export function BuyerForm({ target, id, back, categories, initial }: { target: "lead" | "customer"; id: string; back: string; categories: (readonly [string, string])[]; initial: Initial }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveBuyerAction, {});
  const err = state.fields ?? {};
  const text = (name: "budget" | "min_quantity" | "target_margin_pct" | "max_turnover_days", label: string, placeholder: string, hint?: string) => (
    <Field label={label} htmlFor={name} error={err[name]} hint={hint}><Input id={name} name={name} inputMode="decimal" placeholder={placeholder} defaultValue={initial[name]} aria-invalid={Boolean(err[name])} /></Field>
  );
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
      <input type="hidden" name="target" value={target} /><input type="hidden" name="target_id" value={id} />
      <Card className="space-y-5 p-5 sm:p-6">
        <p className="text-sm text-neutral-600">Preencha só o que a loja contou. O que ficar em branco aparece como “falta confirmar” nas combinações.</p>
        {categories.length ? <Chips name="category_ids" legend="Categorias que compra" options={categories} chosen={initial.category_ids} error={err.category_ids} />
          : <p className="text-sm text-neutral-600">Nenhuma categoria cadastrada ainda.</p>}
        <Chips name="conditions" legend="Condições que aceita" options={Object.entries(CONDITIONS)} chosen={initial.conditions} />
        <Chips name="channels" legend="Onde vende" options={Object.entries(CHANNELS)} chosen={initial.channels} />
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Tamanho da compra</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("budget", "Investe até, por compra (R$)", "5.000,00")}
          {text("min_quantity", "Quantidade mínima que interessa", "50")}
          {text("target_margin_pct", "Quanto quer que sobre por venda (%)", "25")}
          {text("max_turnover_days", "Em quantos dias quer vender tudo", "90")}
        </div>
      </Card>
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Frete" htmlFor="freight" error={err.freight}>
            <Select id="freight" name="freight" defaultValue={initial.freight}><option value="">Não informado</option><option value="supplier">Quer frete incluso</option><option value="any">Aceita pagar o frete</option></Select>
          </Field>
          <Field label="Pagamento" htmlFor="payment_terms" error={err.payment_terms}><Input id="payment_terms" name="payment_terms" maxLength={200} placeholder="Boleto 30 dias" defaultValue={initial.payment_terms} /></Field>
        </div>
        <Chips name="states" legend="Só compra de alguns estados?" hint="Marque só se a loja recusar os outros. Se ela compra de qualquer lugar, deixe em branco." options={UF.map((u) => [u, u] as const)} chosen={initial.states} />
        <Field label="Observações" htmlFor="notes" error={err.notes}><textarea id="notes" name="notes" rows={3} maxLength={2000} defaultValue={initial.notes} placeholder="Marcas preferidas, época de compra" className={inputClass} /></Field>
        <label className="flex items-start gap-3 text-sm text-neutral-800"><input type="checkbox" name="looking" value="yes" defaultChecked={initial.looking} className="mt-0.5 h-5 w-5 shrink-0 accent-accent-700" /><span><span className="font-medium">Está comprando agora</span><br /><span className="text-neutral-600">Desmarque para a loja não aparecer nas combinações.</span></span></label>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={pending}>{pending ? "Salvando…" : "Salvar perfil"}</Button>
        <ButtonLink href={back} size="lg" variant="outline">Cancelar</ButtonLink>
      </div>
    </form>
  );
}
