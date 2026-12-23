"use client";

import { useActionState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveProposalSettingsAction } from "../actions";

export function ProposalSettingsForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProposalSettingsAction, {});
  const values = state.values ?? initial;
  return (
    <Card className="max-w-2xl p-6">
      <form action={action} className="space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <Field label="Desconto máximo sem aprovação (%)" htmlFor="max_discount" error={state.fields?.max_discount} hint="Vale para cada produto da proposta. Acima disso, CEO, CCO ou Gestor precisa aprovar. Em branco, ninguém precisa de aprovação.">
          <Input id="max_discount" name="max_discount" inputMode="decimal" placeholder="Sem limite" defaultValue={values.max_discount} aria-invalid={Boolean(state.fields?.max_discount)} />
        </Field>
        <Field label="Validade de uma proposta nova (dias)" htmlFor="valid_days" error={state.fields?.valid_days} hint="Dá para mudar em cada proposta.">
          <Input id="valid_days" name="valid_days" inputMode="numeric" defaultValue={values.valid_days} aria-invalid={Boolean(state.fields?.valid_days)} />
        </Field>
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar"}</Button>
      </form>
    </Card>
  );
}
