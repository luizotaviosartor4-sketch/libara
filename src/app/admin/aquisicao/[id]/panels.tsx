"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { ACTIVITY_LABEL, ACTIVITY_TYPES } from "@/lib/crm/leads";
import { addActivityAction, moveStageAction } from "../actions";

export type StageOption = { id: string; code: string; name: string };

export function StageForm({ opportunityId, current, stages }: { opportunityId: string; current: string; stages: StageOption[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(moveStageAction, {});
  const [selected, setSelected] = useState(current);
  const err = state.fields ?? {};
  const losing = stages.find((s) => s.id === selected)?.code === "lost" && selected !== current;
  // Envio manual: com action={...} o React reinicia o formulário e a etapa escolhida
  // voltaria para a primeira da lista quando o banco recusa a mudança.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">Etapa do funil</h2>
      <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && selected === current && <Alert tone="success">{state.message}</Alert>}
        <input type="hidden" name="opportunity_id" value={opportunityId} />
        <Field label="Etapa" htmlFor="stage_id" error={err.stage_id}>
          <Select id="stage_id" name="stage_id" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        {losing && (
          <Field label="Motivo da perda" htmlFor="lost_reason" error={err.lost_reason}>
            <Input id="lost_reason" name="lost_reason" defaultValue={state.values?.lost_reason} placeholder="Preço, sem interesse, cadastro duplicado…" />
          </Field>
        )}
        {!losing && <input type="hidden" name="lost_reason" value="" />}
        <Button variant="outline" disabled={pending || selected === current}>{pending ? "Salvando…" : "Mudar etapa"}</Button>
      </form>
    </Card>
  );
}

/** Registro de contato em um lead ou cliente. "open": aceita agendar o próximo. */
export function ActivityForm({ target, open, blocked }: { target: { lead_id: string } | { customer_id: string } | { supplier_lead_id: string }; open: boolean; /** pediu para não ser contatado: só anotação */ blocked?: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addActivityAction, {});
  const v = state.values ?? {};
  const err = state.fields ?? {};
  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-950">{blocked ? "Registrar anotação" : "Registrar contato"}</h2>
      <form action={action} className="mt-3 space-y-4" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        {Object.entries(target).map(([name, id]) => <input key={name} type="hidden" name={name} value={id} />)}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo" htmlFor="type" error={err.type}>
            <Select id="type" name="type" key={`type-${v.type ?? ""}`} defaultValue={v.type ?? (blocked ? "note" : "whatsapp")}>
              {ACTIVITY_TYPES.filter((t) => !blocked || t === "note").map((t) => <option key={t} value={t}>{ACTIVITY_LABEL[t]}</option>)}
            </Select>
          </Field>
          {open && !blocked ? (
            <Field label="Próximo contato" htmlFor="next_action_at" error={err.next_action_at} hint="Opcional. Horário de Brasília.">
              <Input id="next_action_at" name="next_action_at" type="datetime-local" defaultValue={v.next_action_at} aria-invalid={Boolean(err.next_action_at)} />
            </Field>
          ) : <input type="hidden" name="next_action_at" value="" />}
        </div>
        <Field label="O que aconteceu" htmlFor="description" error={err.description}>
          <textarea id="description" name="description" rows={3} defaultValue={v.description} className={inputClass} aria-invalid={Boolean(err.description)} />
        </Field>
        <Button disabled={pending}>{pending ? "Registrando…" : "Registrar"}</Button>
      </form>
    </Card>
  );
}
