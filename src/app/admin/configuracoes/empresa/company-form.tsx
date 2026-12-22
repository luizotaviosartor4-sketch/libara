"use client";

import { useActionState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveCompanyAction } from "../actions";

const FIELDS = [
  { name: "name", label: "Nome da empresa", required: true },
  { name: "legal_name", label: "Razão social" },
  { name: "document", label: "CNPJ" },
  { name: "email", label: "E-mail", type: "email" },
  { name: "phone", label: "Telefone", type: "tel" },
  { name: "whatsapp", label: "WhatsApp", type: "tel" },
  { name: "address", label: "Endereço", wide: true },
] as const;

export function CompanyForm({ company }: { company: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCompanyAction, {});
  const values = state.values ?? company;
  return (
    <Card className="p-6">
      <form action={action} className="space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <Field key={f.name} label={f.label} htmlFor={f.name} error={state.fields?.[f.name]} className={"wide" in f ? "sm:col-span-2" : undefined}>
              <Input id={f.name} name={f.name} type={"type" in f ? f.type : "text"} required={"required" in f}
                defaultValue={values[f.name] ?? ""} aria-invalid={Boolean(state.fields?.[f.name])} />
            </Field>
          ))}
        </div>
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar dados"}</Button>
      </form>
    </Card>
  );
}
