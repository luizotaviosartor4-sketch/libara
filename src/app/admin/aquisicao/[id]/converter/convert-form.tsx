"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { CUSTOMER_TYPE_LABEL } from "@/lib/utils/format";
import { convertLeadAction } from "../../actions";

export function ConvertForm({ id, initial, approves }: { id: string; initial: Record<string, string>; approves: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(convertLeadAction, {});
  const [person, setPerson] = useState(initial.person_type);
  const err = state.fields ?? {};
  const text = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input id={name} name={name} defaultValue={initial[name]} aria-invalid={Boolean(err[name])} {...props} />
  );
  // Envio manual: com action={...} o React reiniciaria os campos quando há erro.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        <input type="hidden" name="id" value={id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Perfil" htmlFor="customer_type" error={err.customer_type}>
            <Select id="customer_type" name="customer_type" defaultValue={initial.customer_type}>
              {(["retailer", "reseller", "company"] as const).map((t) => <option key={t} value={t}>{CUSTOMER_TYPE_LABEL[t]}</option>)}
            </Select>
          </Field>
          <Field label="Tipo de pessoa" htmlFor="person_type" error={err.person_type}>
            <Select id="person_type" name="person_type" value={person} onChange={(e) => setPerson(e.target.value)}>
              <option value="PJ">Empresa (CNPJ)</option>
              <option value="PF">Pessoa física (CPF)</option>
            </Select>
          </Field>
          <Field label={person === "PF" ? "CPF" : "CNPJ"} htmlFor="document" error={err.document}>{text("document", { required: true, autoComplete: "off" })}</Field>
          <Field label={person === "PF" ? "Nome completo" : "Razão social"} htmlFor="legal_name" error={err.legal_name}>{text("legal_name", { required: true })}</Field>
          <Field label="Nome da loja" htmlFor="trade_name" error={err.trade_name}>{text("trade_name")}</Field>
          <Field label="Responsável" htmlFor="contact_name" error={err.contact_name}>{text("contact_name", { required: true })}</Field>
          <Field label="E-mail" htmlFor="email" error={err.email}>{text("email", { type: "email", required: true })}</Field>
          <Field label="WhatsApp ou telefone" htmlFor="phone" error={err.phone}>{text("phone", { type: "tel", required: true, placeholder: "(11) 99999-0000" })}</Field>
          <Field label="Inscrição estadual" htmlFor="state_registration" error={err.state_registration} hint="Opcional.">{text("state_registration")}</Field>
        </div>
        <p className="text-sm text-neutral-600">{approves ? "O cliente já entra aprovado." : "O cadastro vai para aprovação antes de o cliente comprar."}</p>
        <Button size="lg" className="w-full sm:w-auto" disabled={pending}>{pending ? "Salvando…" : "Transformar em cliente"}</Button>
      </form>
    </Card>
  );
}
