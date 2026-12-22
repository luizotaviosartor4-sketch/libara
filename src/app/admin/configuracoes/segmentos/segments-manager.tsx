"use client";

import { useActionState, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Field, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveSegmentAction } from "../actions";
import { RowButtons } from "../row-buttons";

type Segment = { id: string; name: string; description: string | null; active: boolean };

export function SegmentsManager({ segments }: { segments: Segment[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="font-semibold text-navy-950">Novo segmento</h2>
        <p className="mb-4 mt-1 text-sm text-neutral-600">
          Mercados em que a LIBARA atua. Classificam lojistas, leads, fornecedores e categorias.
        </p>
        <SegmentForm />
      </Card>
      {!segments.length ? (
        <Card className="p-10 text-center text-sm text-neutral-600">Nenhum segmento cadastrado. Crie o primeiro acima.</Card>
      ) : (
        <Card>
          <ul className="divide-y divide-neutral-100">
            {segments.map((s) => (
              <li key={s.id} className="px-5 py-4">
                {editing === s.id ? (
                  <SegmentForm segment={s} onDone={() => setEditing(null)} />
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 text-sm">
                      <p className="flex items-center gap-2 font-medium text-neutral-900">
                        {s.name}{!s.active && <Badge>Inativo</Badge>}
                      </p>
                      {s.description && <p className="mt-0.5 text-neutral-600">{s.description}</p>}
                    </div>
                    <RowButtons table="segments" id={s.id} name={s.name} active={s.active} onEdit={() => setEditing(s.id)} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function SegmentForm({ segment, onDone }: { segment?: Segment; onDone?: () => void }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveSegmentAction, {});
  useEffect(() => { if (state.ok) onDone?.(); }, [state, onDone]);
  const v = state.values ?? { name: segment?.name ?? "", description: segment?.description ?? "" };
  const key = segment?.id ?? "novo";

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && !segment && <Alert tone="success">{state.message}</Alert>}
      {segment && <input type="hidden" name="id" value={segment.id} />}
      <div className="grid items-start gap-4 sm:grid-cols-[1fr_2fr_auto]">
        <Field label="Nome" htmlFor={`name-${key}`} error={state.fields?.name}>
          <Input id={`name-${key}`} name="name" defaultValue={v.name} required maxLength={80} aria-invalid={Boolean(state.fields?.name)} />
        </Field>
        <Field label="Descrição (opcional)" htmlFor={`description-${key}`} error={state.fields?.description}>
          <Input id={`description-${key}`} name="description" defaultValue={v.description} maxLength={300} />
        </Field>
        <div className="flex gap-2 sm:pt-[1.625rem]">
          <Button disabled={pending}>{pending ? "Salvando…" : segment ? "Salvar" : "Criar segmento"}</Button>
          {onDone && <Button type="button" variant="ghost" onClick={onDone}>Cancelar</Button>}
        </div>
      </div>
    </form>
  );
}
