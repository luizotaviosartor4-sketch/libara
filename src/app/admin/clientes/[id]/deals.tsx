"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/lib/actions/result";
import { formatBRL } from "@/lib/utils/format";
import { StageBadge } from "../../aquisicao/badges";
import { createDealAction } from "../actions";

export type CustomerDeal = { id: string; title: string; value: number | null; code: string; stage: string; people: string | null };

export function Deals({ customerId, name, deals, stages, canWrite }: {
  customerId: string; name: string; deals: CustomerDeal[]; stages: { id: string; name: string; code: string }[]; canWrite: boolean;
}) {
  const [creating, setCreating] = useState(false);
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Negociações</h2>
        {canWrite && <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus aria-hidden className="h-4 w-4" /> Nova negociação</Button>}
      </div>
      {deals.length ? (
        <ul className="mt-3 divide-y divide-neutral-100">
          {deals.map((d) => (
            <li key={d.id} className="animate-enter flex items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0"><p className="break-words font-medium text-neutral-900">{d.title}</p>{d.value !== null && <p className="text-neutral-600">{formatBRL(d.value)} por mês</p>}{d.people && <p className="break-words text-neutral-600">{d.people}</p>}</div>
              <span className="shrink-0"><StageBadge code={d.code} name={d.stage} /></span>
            </li>
          ))}
        </ul>
      ) : <p className="py-3 text-sm text-neutral-600">Nenhuma negociação registrada.</p>}
      {deals.length > 0 && (
        <Link href={`/admin/funil?${new URLSearchParams({ q: name })}`} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-accent-700 hover:underline">
          Ver no funil <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      )}
      {creating && <DealSheet customerId={customerId} name={name} stages={stages} onClose={() => setCreating(false)} />}
    </Card>
  );
}

function DealSheet({ customerId, name, stages, onClose }: { customerId: string; name: string; stages: { id: string; name: string; code: string }[]; onClose: () => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createDealAction, {});
  const err = state.fields ?? {};
  useEffect(() => { if (state.ok) onClose(); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Sheet title="Nova negociação" subtitle={name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="customer_id" value={customerId} />
        <Field label="O que está em negociação" htmlFor="title" error={err.title}>
          <Input id="title" name="title" autoFocus maxLength={160} placeholder="Reposição de perfumaria" aria-invalid={Boolean(err.title)} />
        </Field>
        <Field label="Potencial de compra por mês (R$)" htmlFor="estimated_value" error={err.estimated_value} hint="Opcional.">
          <Input id="estimated_value" name="estimated_value" inputMode="decimal" placeholder="5.000,00" aria-invalid={Boolean(err.estimated_value)} />
        </Field>
        <Field label="Etapa" htmlFor="stage_id" error={err.stage_id}>
          <Select id="stage_id" name="stage_id" defaultValue={stages.find((s) => s.code === "negotiating")?.id}>
            {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Button size="lg" className="w-full" disabled={pending}>{pending ? "Salvando…" : "Criar negociação"}</Button>
      </form>
    </Sheet>
  );
}
