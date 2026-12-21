"use client";

import { useActionState, useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { parentOptions, type CategoryRow } from "@/lib/categories";
import { saveCategoryAction } from "../actions";
import { RowButtons } from "../row-buttons";

type Segment = { id: string; name: string; active: boolean };

export function CategoriesManager({ categories, segments }: { categories: CategoryRow[]; segments: Segment[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const segmentName = new Map(segments.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="font-semibold text-navy-950">Nova categoria</h2>
        <p className="mb-4 mt-1 text-sm text-neutral-600">
          Crie categorias para qualquer tipo de mercadoria. Para uma subcategoria, escolha a categoria a que ela pertence.
        </p>
        <CategoryForm categories={categories} segments={segments} />
      </Card>
      {!categories.length ? (
        <Card className="p-10 text-center text-sm text-neutral-600">Nenhuma categoria cadastrada. Crie a primeira acima.</Card>
      ) : (
        <Card>
          <ul className="divide-y divide-neutral-100">
            {categories.map((c) => (
              <li key={c.id} className="px-5 py-3">
                {editing === c.id ? (
                  <CategoryForm category={c} categories={parentOptions(categories, c.id)} segments={segments} onDone={() => setEditing(null)} />
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex min-w-0 flex-wrap items-center gap-2 text-sm" style={{ paddingLeft: `${Math.min(c.depth, 5) * 1.25}rem` }}>
                      {c.depth > 0 && <span aria-hidden className="h-px w-3 bg-neutral-300" />}
                      <span className={c.depth ? "text-neutral-800" : "font-medium text-neutral-900"}>{c.name}</span>
                      {c.segment_id && segmentName.has(c.segment_id) && <Badge tone="blue">{segmentName.get(c.segment_id)}</Badge>}
                      {!c.active && <Badge>Inativa</Badge>}
                    </p>
                    <RowButtons table="categories" id={c.id} name={c.name} active={c.active} onEdit={() => setEditing(c.id)} />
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

function CategoryForm({ category, categories, segments, onDone }: {
  category?: CategoryRow; categories: CategoryRow[]; segments: Segment[]; onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCategoryAction, {});
  useEffect(() => { if (state.ok) onDone?.(); }, [state, onDone]);
  const v = state.values ?? { name: category?.name ?? "", parent_id: category?.parent_id ?? "", segment_id: category?.segment_id ?? "" };
  const key = category?.id ?? "nova";

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && !category && <Alert tone="success">{state.message}</Alert>}
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <Field label="Nome" htmlFor={`name-${key}`} error={state.fields?.name}>
          <Input id={`name-${key}`} name="name" defaultValue={v.name} required maxLength={80} aria-invalid={Boolean(state.fields?.name)} />
        </Field>
        <Field label="Pertence a" htmlFor={`parent-${key}`} error={state.fields?.parent_id}>
          <Select id={`parent-${key}`} name="parent_id" key={`p-${v.parent_id}`} defaultValue={v.parent_id}>
            <option value="">Nenhuma (categoria principal)</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(c.depth)}{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Segmento (opcional)" htmlFor={`segment-${key}`} error={state.fields?.segment_id}>
          <Select id={`segment-${key}`} name="segment_id" key={`s-${v.segment_id}`} defaultValue={v.segment_id}>
            <option value="">Todos os segmentos</option>
            {segments.filter((s) => s.active || s.id === v.segment_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <div className="flex gap-2 lg:pt-[1.625rem]">
          <Button disabled={pending}>{pending ? "Salvando…" : category ? "Salvar" : "Criar categoria"}</Button>
          {onDone && <Button type="button" variant="ghost" onClick={onDone}>Cancelar</Button>}
        </div>
      </div>
    </form>
  );
}
