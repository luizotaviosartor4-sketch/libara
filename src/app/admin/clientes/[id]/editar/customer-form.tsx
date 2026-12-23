"use client";

import { startTransition, useActionState } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { CUSTOMER_TYPE_LABEL } from "@/lib/utils/format";
import type { Option } from "../../../aquisicao/options";
import { updateCustomerAction } from "../../actions";

export function CustomerForm({ id, person, initial, segments, team }: { id: string; person: string; initial: Record<string, string>; segments: Option[]; team: Option[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateCustomerAction, {});
  const err = state.fields ?? {};
  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label} htmlFor={name} error={err[name]}><Input id={name} name={name} defaultValue={initial[name]} aria-invalid={Boolean(err[name])} {...props} /></Field>
  );
  const list = (name: string, label: string, options: Option[], empty?: string) => (
    <Field label={label} htmlFor={name} error={err[name]}>
      <Select id={name} name={name} defaultValue={initial[name]}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </Select>
    </Field>
  );
  // Envio manual: com action={...} o React reiniciaria os campos quando há erro.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit} noValidate className="space-y-6">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        <input type="hidden" name="id" value={id} />
        <div className="grid gap-4 sm:grid-cols-2">
          {text("trade_name", "Nome da loja")}
          {text("legal_name", person === "PF" ? "Nome completo" : "Razão social")}
          {text("contact_name", "Responsável")}
          {text("phone", "WhatsApp ou telefone", { type: "tel" })}
          {text("email", "E-mail de contato", { type: "email" })}
          {list("customer_type", "Perfil", (["retailer", "reseller", "company"] as const).map((t) => ({ id: t, name: CUSTOMER_TYPE_LABEL[t] })))}
          {list("segment_id", "Segmento", segments, "Não informado")}
          {text("monthly_volume_estimate", "Potencial de compra por mês (R$)", { inputMode: "decimal", placeholder: "5.000,00" })}
          {list("assigned_seller_id", "Atendido por", team, "Ninguém definido")}
          {text("state_registration", "Inscrição estadual")}
          {text("website", "Site ou rede social")}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending}>{pending ? "Salvando…" : "Salvar alterações"}</Button>
          <ButtonLink href={`/admin/clientes/${id}`} variant="ghost">Cancelar</ButtonLink>
        </div>
      </form>
    </Card>
  );
}
