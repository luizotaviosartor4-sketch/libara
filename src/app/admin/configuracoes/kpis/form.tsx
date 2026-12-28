"use client";

import { startTransition, useActionState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveKpiTargetsAction } from "../../kpis/actions";

const FIELDS = [
  { name: "contact_hours", label: "Prazo do primeiro contato (horas)", hint: "Depois disso, o lead aparece como atrasado." },
  { name: "stale_days", label: "Estoque parado depois de (dias)", hint: "Sem nenhuma saída nesse tempo, o produto entra no aviso." },
  { name: "min_margin_pct", label: "Margem mínima (%)", hint: "Avisa quando uma venda fica abaixo. Vazio desliga o aviso." },
  { name: "commission_pct", label: "Comissão sobre a venda (%)", hint: "Descontada da margem. Vazio se não houver." },
  { name: "logistics_pct", label: "Frete e logística (% da venda)", hint: "Estimativa do custo que fica com a LIBARA. Vazio se não souber." },
];

export function TargetsForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveKpiTargetsAction, {});
  const err = state.fields ?? {}, v = state.values ?? initial;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="max-w-2xl p-6">
      <h2 className="font-semibold text-navy-950">Metas e limites dos KPIs</h2>
      <p className="mt-1 text-sm text-neutral-600">Os avisos e o plano de ação da tela KPIs usam estes números.</p>
      <form onSubmit={submit} noValidate className="mt-5 space-y-5">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => <Field key={f.name} label={f.label} htmlFor={f.name} error={err[f.name]} hint={f.hint}><Input id={f.name} name={f.name} inputMode="decimal" maxLength={6} defaultValue={v[f.name] ?? ""} aria-invalid={Boolean(err[f.name])} /></Field>)}
        </div>
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar"}</Button>
      </form>
    </Card>
  );
}
