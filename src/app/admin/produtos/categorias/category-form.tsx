"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { Checkbox, FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveCategoryAction } from "../actions";

type Cat = { id?: string; name: string; slug: string; parent_id: string | null; description: string | null; sort_order: number; active: boolean };
type Option = { id: string; name: string; depth: number };

export function CategoryForm({ category, options, onDone }: { category?: Cat; options: Option[]; onDone?: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(saveCategoryAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (!category) ref.current?.reset();
      onDone?.();
    }
  }, [state, category, onDone]);
  const e = state.errors ?? {};
  const c = category ?? { name: "", slug: "", parent_id: null, description: "", sort_order: 0, active: true };
  const suffix = category?.id ?? "new";

  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_90px]">
      {category?.id && <input type="hidden" name="id" value={category.id} />}
      <Field label="Nome" htmlFor={`name-${suffix}`} error={e.name}>
        <Input id={`name-${suffix}`} name="name" defaultValue={c.name} required maxLength={80} />
      </Field>
      <Field label="Dentro de" htmlFor={`parent-${suffix}`} error={e.parent_id}>
        <Select id={`parent-${suffix}`} name="parent_id" defaultValue={c.parent_id ?? ""}>
          <option value="">— Categoria principal —</option>
          {options.filter((o) => o.id !== category?.id).map((o) => (
            <option key={o.id} value={o.id}>{"\u00a0\u00a0".repeat(o.depth)}{o.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Slug" htmlFor={`slug-${suffix}`} error={e.slug} hint="Vazio = gerado pelo nome">
        <Input id={`slug-${suffix}`} name="slug" defaultValue={c.slug} maxLength={90} />
      </Field>
      <Field label="Ordem" htmlFor={`sort-${suffix}`} error={e.sort_order}>
        <Input id={`sort-${suffix}`} name="sort_order" type="number" min={0} defaultValue={c.sort_order} />
      </Field>
      <Field label="Descrição" htmlFor={`desc-${suffix}`} error={e.description} className="sm:col-span-2 lg:col-span-3">
        <Input id={`desc-${suffix}`} name="description" defaultValue={c.description ?? ""} maxLength={500} />
      </Field>
      <div className="flex items-end pb-2"><Checkbox name="active" label="Ativa" defaultChecked={c.active} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4">
        <SubmitButton size="sm">{category?.id ? "Salvar" : "Criar categoria"}</SubmitButton>
        {onDone && category?.id && <Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancelar</Button>}
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function EditableCategory({ category, options, children }: { category: Cat; options: Option[]; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <div className="rounded-lg bg-neutral-50 p-4"><CategoryForm category={category} options={options} onDone={() => setEditing(false)} /></div>;
  return (
    <div className="flex items-center justify-between gap-3">
      {children}
      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Editar</Button>
    </div>
  );
}
