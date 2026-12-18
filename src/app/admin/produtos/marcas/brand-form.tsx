"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button, Input } from "@/components/ui";
import { Checkbox, FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveBrandAction } from "../actions";

type Brand = { id?: string; name: string; slug: string; is_own_brand: boolean; active: boolean };

export function BrandForm({ brand, onDone }: { brand?: Brand; onDone?: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(saveBrandAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (!brand) ref.current?.reset();
      onDone?.();
    }
  }, [state, brand, onDone]);
  const b = brand ?? { name: "", slug: "", is_own_brand: false, active: true };
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-center gap-3">
      {brand?.id && <input type="hidden" name="id" value={brand.id} />}
      <Input name="name" defaultValue={b.name} placeholder="Nome da marca" required maxLength={80} className="w-56" aria-label="Nome da marca" aria-invalid={Boolean(state.errors?.name)} />
      <Input name="slug" defaultValue={b.slug} placeholder="slug (automático)" maxLength={90} className="w-48" aria-label="Slug" />
      <Checkbox name="is_own_brand" label="Marca própria" defaultChecked={b.is_own_brand} />
      <Checkbox name="active" label="Ativa" defaultChecked={b.active} />
      <SubmitButton size="sm">{brand?.id ? "Salvar" : "Criar marca"}</SubmitButton>
      {onDone && brand?.id && <Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancelar</Button>}
      <FormMessage state={state.errors?.name ? { error: state.errors.name } : state} />
    </form>
  );
}

export function EditableBrand({ brand, children }: { brand: Brand; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <BrandForm brand={brand} onDone={() => setEditing(false)} />;
  return (
    <div className="flex items-center justify-between gap-3">
      {children}
      <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Editar</Button>
    </div>
  );
}
