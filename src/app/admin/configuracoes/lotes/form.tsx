"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { DEFAULT_WEIGHTS, FACTORS, type Factor } from "@/lib/match/score";
import { cn } from "@/lib/utils/format";
import { saveScoreWeightsAction } from "../actions";

export function WeightsForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveScoreWeightsAction, {});
  const [values, setValues] = useState(initial);
  const err = state.fields ?? {}, keys = Object.keys(FACTORS) as Factor[];
  const sum = keys.reduce((s, k) => s + (Number(values[k]) || 0), 0);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="max-w-2xl p-6">
      <h2 className="font-semibold text-navy-950">Peso de cada ponto na nota</h2>
      <p className="mt-1 text-sm text-neutral-600">A soma precisa dar 100. Zero tira o ponto da conta. Os valores iniciais são um ponto de partida: ajuste conforme as vendas reais.</p>
      <form onSubmit={submit} noValidate className="mt-5 space-y-5">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {err.sum && <Alert tone="error">{err.sum}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {keys.map((k) => (
            <Field key={k} label={FACTORS[k].label} htmlFor={k} error={err[k]} hint={FACTORS[k].hint}>
              <Input id={k} name={k} inputMode="numeric" maxLength={3} value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} aria-invalid={Boolean(err[k])} />
            </Field>
          ))}
        </div>
        <p role="status" className={cn("text-sm font-medium", sum === 100 ? "text-neutral-800" : "text-red-700")}>Soma: {sum} de 100</p>
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending || sum !== 100}>{pending ? "Salvando…" : "Salvar"}</Button>
          <Button type="button" variant="outline" onClick={() => setValues(Object.fromEntries(keys.map((k) => [k, String(DEFAULT_WEIGHTS[k])])))}>Voltar ao inicial</Button>
        </div>
      </form>
    </Card>
  );
}
