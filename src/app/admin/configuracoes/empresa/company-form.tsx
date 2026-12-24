"use client";

import { useActionState } from "react";
import { Building2, Phone, type LucideIcon } from "lucide-react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveCompanyAction } from "../actions";

type FieldDef = { name: string; label: string; type?: string; required?: boolean; wide?: boolean };
const SECTIONS: { title: string; note: string; icon: LucideIcon; fields: FieldDef[] }[] = [
  { title: "Identificação", note: "Aparece nas propostas, nos pedidos e nos relatórios em PDF.", icon: Building2, fields: [
    { name: "name", label: "Nome da empresa", required: true }, { name: "document", label: "CNPJ" }, { name: "legal_name", label: "Razão social", wide: true },
  ] },
  { title: "Contato", note: "Como o cliente fala com a LIBARA.", icon: Phone, fields: [
    { name: "whatsapp", label: "WhatsApp", type: "tel" }, { name: "phone", label: "Telefone", type: "tel" },
    { name: "email", label: "E-mail", type: "email", wide: true }, { name: "address", label: "Endereço", wide: true },
  ] },
];

export function CompanyForm({ company }: { company: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCompanyAction, {});
  const values = state.values ?? company;
  return (
    <form action={action} className="stagger-list max-w-3xl space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      {SECTIONS.map(({ title, note, icon: Icon, fields }) => (
        <Card key={title} className="p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-950 text-white"><Icon className="h-5 w-5" /></span>
            <div className="min-w-0"><h2 className="font-semibold text-navy-950">{title}</h2><p className="text-sm leading-snug text-neutral-600">{note}</p></div>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <Field key={f.name} label={f.label} htmlFor={f.name} error={state.fields?.[f.name]} className={f.wide ? "sm:col-span-2" : undefined}>
                <Input id={f.name} name={f.name} type={f.type ?? "text"} required={f.required} defaultValue={values[f.name] ?? ""} aria-invalid={Boolean(state.fields?.[f.name])} />
              </Field>
            ))}
          </div>
        </Card>
      ))}
      <Button size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Salvando…" : "Salvar dados"}</Button>
    </form>
  );
}
