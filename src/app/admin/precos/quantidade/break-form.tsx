"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { FormMessage, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { saveQuantityBreakAction } from "../actions";

export function BreakForm({ categories }: { categories: { id: string; name: string; depth: number }[] }) {
  const [state, action] = useActionState<ActionState, FormData>(saveQuantityBreakAction, {});
  const [appliesTo, setAppliesTo] = useState("all");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-3">
      <Field label="Vale para" htmlFor="applies_to">
        <Select id="applies_to" name="applies_to" value={appliesTo} onChange={(ev) => setAppliesTo(ev.target.value)} className="w-48">
          <option value="all">Todos os produtos</option>
          <option value="category">Uma categoria</option>
          <option value="product">Um produto</option>
        </Select>
      </Field>
      {appliesTo === "category" && (
        <Field label="Categoria" htmlFor="category_id" error={e.category_id}>
          <Select id="category_id" name="category_id" className="w-56">
            <option value="">Escolha…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(c.depth)}{c.name}</option>)}
          </Select>
        </Field>
      )}
      {appliesTo === "product" && (
        <Field label="SKU" htmlFor="product_sku" error={e.product_sku}>
          <Input id="product_sku" name="product_sku" className="w-40 uppercase" />
        </Field>
      )}
      <Field label="A partir de (un.)" htmlFor="min_quantity" error={e.min_quantity}>
        <Input id="min_quantity" name="min_quantity" type="number" min={2} required className="w-32" />
      </Field>
      <Field label="Desconto (%)" htmlFor="discount_percent" error={e.discount_percent}>
        <Input id="discount_percent" name="discount_percent" inputMode="decimal" required className="w-32" />
      </Field>
      <SubmitButton>Criar faixa</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
