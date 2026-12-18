"use client";

import { useActionState, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import { Checkbox, FormMessage, Textarea, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { decimalInput } from "@/lib/validation/catalog";
import { saveDiscountRuleAction } from "../actions";

export type RuleValues = {
  id?: string; name: string; description: string | null; is_promotion: boolean;
  scope: "all" | "category" | "brand" | "product"; category_id: string | null; brand_id: string | null; product_sku: string | null;
  target: "all" | "tier" | "customer"; tier_id: string | null; customer_id: string | null;
  discount_percent: number | null; min_quantity: number; starts_at: string; ends_at: string; active: boolean;
};

type Opt = { id: string; name: string; depth?: number };

export function RuleForm({ rule, categories, brands, tiers, customers }: {
  rule: RuleValues; categories: Opt[]; brands: Opt[]; tiers: Opt[]; customers: Opt[];
}) {
  const [state, action] = useActionState<ActionState, FormData>(saveDiscountRuleAction, {});
  const [scope, setScope] = useState(rule.scope);
  const [target, setTarget] = useState(rule.target);
  const e = state.errors ?? {};

  return (
    <form action={action} className="space-y-5" noValidate>
      {rule.id && <input type="hidden" name="id" value={rule.id} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_160px_160px]">
        <Field label="Nome" htmlFor="name" error={e.name} hint="Aparece para a equipe e no detalhe do preço">
          <Input id="name" name="name" defaultValue={rule.name} required maxLength={100} />
        </Field>
        <Field label="Desconto (%)" htmlFor="discount_percent" error={e.discount_percent}>
          <Input id="discount_percent" name="discount_percent" inputMode="decimal" defaultValue={decimalInput(rule.discount_percent)} required />
        </Field>
        <Field label="A partir de (un.)" htmlFor="min_quantity" error={e.min_quantity} hint="Quantidade na linha do pedido">
          <Input id="min_quantity" name="min_quantity" type="number" min={1} defaultValue={rule.min_quantity} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-3 rounded-lg border border-neutral-200 p-4">
          <legend className="px-1 text-sm font-medium text-neutral-700">Vale para quais produtos</legend>
          <Select name="scope" value={scope} onChange={(ev) => setScope(ev.target.value as RuleValues["scope"])} aria-label="Abrangência">
            <option value="all">Todos os produtos</option>
            <option value="category">Uma categoria (inclui subcategorias)</option>
            <option value="brand">Uma marca</option>
            <option value="product">Um produto</option>
          </Select>
          {scope === "category" && (
            <Field label="Categoria" htmlFor="category_id" error={e.category_id}>
              <Select id="category_id" name="category_id" defaultValue={rule.category_id ?? ""}>
                <option value="">Escolha…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(c.depth ?? 0)}{c.name}</option>)}
              </Select>
            </Field>
          )}
          {scope === "brand" && (
            <Field label="Marca" htmlFor="brand_id" error={e.brand_id}>
              <Select id="brand_id" name="brand_id" defaultValue={rule.brand_id ?? ""}>
                <option value="">Escolha…</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          {scope === "product" && (
            <Field label="SKU do produto" htmlFor="product_sku" error={e.product_sku}>
              <Input id="product_sku" name="product_sku" defaultValue={rule.product_sku ?? ""} className="uppercase" />
            </Field>
          )}
        </fieldset>

        <fieldset className="space-y-3 rounded-lg border border-neutral-200 p-4">
          <legend className="px-1 text-sm font-medium text-neutral-700">Para quais clientes</legend>
          <Select name="target" value={target} onChange={(ev) => setTarget(ev.target.value as RuleValues["target"])} aria-label="Público">
            <option value="all">Todos os clientes aprovados</option>
            <option value="tier">Um nível (Bronze, Prata…)</option>
            <option value="customer">Um cliente específico</option>
          </Select>
          {target === "tier" && (
            <Field label="Nível" htmlFor="tier_id" error={e.tier_id}>
              <Select id="tier_id" name="tier_id" defaultValue={rule.tier_id ?? ""}>
                <option value="">Escolha…</option>
                {tiers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
          )}
          {target === "customer" && (
            <Field label="Cliente" htmlFor="customer_id" error={e.customer_id}>
              <Select id="customer_id" name="customer_id" defaultValue={rule.customer_id ?? ""}>
                <option value="">Escolha…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
          )}
        </fieldset>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Início (horário de Brasília)" htmlFor="starts_at" error={e.starts_at} hint="Vazio = imediato">
          <Input id="starts_at" name="starts_at" type="datetime-local" defaultValue={rule.starts_at} />
        </Field>
        <Field label="Fim" htmlFor="ends_at" error={e.ends_at} hint="Vazio = sem prazo">
          <Input id="ends_at" name="ends_at" type="datetime-local" defaultValue={rule.ends_at} />
        </Field>
      </div>

      <Field label="Observação interna" htmlFor="description" error={e.description}>
        <Textarea id="description" name="description" defaultValue={rule.description ?? ""} rows={2} maxLength={300} className="min-h-0" />
      </Field>

      <div className="flex flex-wrap gap-6">
        <Checkbox name="is_promotion" label="É uma promoção" hint="Mostra o selo “Oferta” na loja e entra na vitrine de ofertas" defaultChecked={rule.is_promotion} />
        <Checkbox name="active" label="Ativa" defaultChecked={rule.active} />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-4">
        <SubmitButton>{rule.id ? "Salvar regra" : "Criar regra"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
