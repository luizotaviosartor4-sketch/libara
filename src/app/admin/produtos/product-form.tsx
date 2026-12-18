"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { Checkbox, FormMessage, Textarea, type ActionState } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { decimalInput } from "@/lib/validation/catalog";
import { saveProductAction } from "./actions";

export type ProductFormValues = {
  id?: string; sku: string; name: string; slug: string; short_description: string | null; description: string | null;
  category_id: string | null; brand_id: string | null; base_price: number | null; suggested_retail_price: number | null;
  min_stock: number; unit: string; min_order_qty: number; order_multiple: number; weight_grams: number | null;
  length_cm: number | null; width_cm: number | null; height_cm: number | null; ean: string | null; ncm: string | null;
  specs: Record<string, string>; is_featured: boolean; launched_at: string | null; active: boolean;
};

export const EMPTY_PRODUCT: ProductFormValues = {
  sku: "", name: "", slug: "", short_description: "", description: "", category_id: null, brand_id: null,
  base_price: null, suggested_retail_price: null, min_stock: 0, unit: "un", min_order_qty: 1, order_multiple: 1,
  weight_grams: null, length_cm: null, width_cm: null, height_cm: null, ean: "", ncm: "", specs: {},
  is_featured: false, launched_at: null, active: true,
};

type Option = { id: string; name: string; depth?: number };

export function ProductForm({ product, categories, brands }: { product: ProductFormValues; categories: Option[]; brands: Option[] }) {
  const [state, action] = useActionState<ActionState, FormData>(saveProductAction, {});
  const [specs, setSpecs] = useState<{ k: string; v: string }[]>(() => {
    const rows = Object.entries(product.specs ?? {}).map(([k, v]) => ({ k, v }));
    return rows.length ? rows : [{ k: "", v: "" }];
  });
  const e = state.errors ?? {};
  const err = (name: string) => (e[name] ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` } : {});

  return (
    <form action={action} className="space-y-6" noValidate>
      {product.id && <input type="hidden" name="id" value={product.id} />}

      <Card className="space-y-5 p-6">
        <h2 className="font-semibold text-navy-950">Identificação</h2>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <Field label="SKU" htmlFor="sku" error={e.sku}>
            <Input id="sku" name="sku" defaultValue={product.sku} required maxLength={40} className="uppercase" {...err("sku")} />
          </Field>
          <Field label="Nome do produto" htmlFor="name" error={e.name}>
            <Input id="name" name="name" defaultValue={product.name} required maxLength={200} {...err("name")} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Categoria" htmlFor="category_id" error={e.category_id}>
            <Select id="category_id" name="category_id" defaultValue={product.category_id ?? ""}>
              <option value="">Sem categoria</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{"\u00a0\u00a0".repeat(c.depth ?? 0)}{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Marca" htmlFor="brand_id" error={e.brand_id}>
            <Select id="brand_id" name="brand_id" defaultValue={product.brand_id ?? ""}>
              <option value="">Sem marca</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Endereço na loja (slug)" htmlFor="slug" error={e.slug} hint="Vazio = gerado pelo nome">
            <Input id="slug" name="slug" defaultValue={product.slug} maxLength={90} placeholder="gerado automaticamente" />
          </Field>
        </div>
        <Field label="Resumo" htmlFor="short_description" error={e.short_description} hint="Aparece abaixo do nome, na página do produto">
          <Input id="short_description" name="short_description" defaultValue={product.short_description ?? ""} maxLength={300} />
        </Field>
        <Field label="Descrição completa" htmlFor="description" error={e.description}>
          <Textarea id="description" name="description" defaultValue={product.description ?? ""} rows={6} maxLength={10000} />
        </Field>
      </Card>

      <Card className="space-y-5 p-6">
        <h2 className="font-semibold text-navy-950">Preço e venda</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Preço de tabela B2B (R$)" htmlFor="base_price" error={e.base_price} hint="Base para níveis e descontos">
            <Input id="base_price" name="base_price" inputMode="decimal" defaultValue={decimalInput(product.base_price)} required {...err("base_price")} />
          </Field>
          <Field label="Preço sugerido de revenda (R$)" htmlFor="suggested_retail_price" error={e.suggested_retail_price} hint="Mostra a margem ao lojista">
            <Input id="suggested_retail_price" name="suggested_retail_price" inputMode="decimal" defaultValue={decimalInput(product.suggested_retail_price)} {...err("suggested_retail_price")} />
          </Field>
          <Field label="Unidade" htmlFor="unit" error={e.unit}>
            <Select id="unit" name="unit" defaultValue={product.unit}>
              {["un", "cx", "pct", "kit", "par", "m"].map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Estoque mínimo (alerta)" htmlFor="min_stock" error={e.min_stock}>
            <Input id="min_stock" name="min_stock" type="number" min={0} defaultValue={product.min_stock} {...err("min_stock")} />
          </Field>
          <Field label="Venda mínima" htmlFor="min_order_qty" error={e.min_order_qty} hint="Quantidade mínima por pedido">
            <Input id="min_order_qty" name="min_order_qty" type="number" min={1} defaultValue={product.min_order_qty} {...err("min_order_qty")} />
          </Field>
          <Field label="Múltiplo de venda" htmlFor="order_multiple" error={e.order_multiple} hint="Ex.: 10 = vende de 10 em 10">
            <Input id="order_multiple" name="order_multiple" type="number" min={1} defaultValue={product.order_multiple} {...err("order_multiple")} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-5 p-6">
        <h2 className="font-semibold text-navy-950">Logística e fiscal</h2>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Peso (g)" htmlFor="weight_grams" error={e.weight_grams}>
            <Input id="weight_grams" name="weight_grams" type="number" min={0} defaultValue={product.weight_grams ?? ""} />
          </Field>
          <Field label="Compr. (cm)" htmlFor="length_cm" error={e.length_cm}>
            <Input id="length_cm" name="length_cm" inputMode="decimal" defaultValue={decimalInput(product.length_cm, 1)} />
          </Field>
          <Field label="Largura (cm)" htmlFor="width_cm" error={e.width_cm}>
            <Input id="width_cm" name="width_cm" inputMode="decimal" defaultValue={decimalInput(product.width_cm, 1)} />
          </Field>
          <Field label="Altura (cm)" htmlFor="height_cm" error={e.height_cm}>
            <Input id="height_cm" name="height_cm" inputMode="decimal" defaultValue={decimalInput(product.height_cm, 1)} />
          </Field>
          <Field label="EAN / GTIN" htmlFor="ean" error={e.ean}>
            <Input id="ean" name="ean" inputMode="numeric" defaultValue={product.ean ?? ""} {...err("ean")} />
          </Field>
          <Field label="NCM" htmlFor="ncm" error={e.ncm}>
            <Input id="ncm" name="ncm" inputMode="numeric" defaultValue={product.ncm ?? ""} placeholder="0000.00.00" {...err("ncm")} />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold text-navy-950">Especificações técnicas</h2>
          <p className="mt-1 text-sm text-neutral-500">Ex.: Potência · 20W, Conector · USB-C, Garantia · 6 meses.</p>
        </div>
        <div className="space-y-2">
          {specs.map((s, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.5fr_auto] gap-2">
              <Input name="spec_key" aria-label={`Especificação ${i + 1}`} placeholder="Característica" value={s.k}
                onChange={(ev) => setSpecs((rows) => rows.map((r, j) => (j === i ? { ...r, k: ev.target.value } : r)))} />
              <Input name="spec_value" aria-label={`Valor ${i + 1}`} placeholder="Valor" value={s.v}
                onChange={(ev) => setSpecs((rows) => rows.map((r, j) => (j === i ? { ...r, v: ev.target.value } : r)))} />
              <Button type="button" variant="ghost" aria-label="Remover linha"
                onClick={() => setSpecs((rows) => (rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ k: "", v: "" }]))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setSpecs((rows) => [...rows, { k: "", v: "" }])} disabled={specs.length >= 40}>
          <Plus className="h-4 w-4" /> Adicionar linha
        </Button>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-navy-950">Vitrine</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Checkbox name="active" label="Produto ativo" hint="Inativo some da loja, mas continua no histórico" defaultChecked={product.active} />
          <Checkbox name="is_featured" label="Destaque na página inicial" defaultChecked={product.is_featured} />
          <Field label="Data de lançamento" htmlFor="launched_at" error={e.launched_at} hint="Aparece em “Lançamentos” por alguns dias">
            <Input id="launched_at" name="launched_at" type="date" defaultValue={product.launched_at ?? ""} />
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-4 border-t border-neutral-200 bg-neutral-50/95 px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
        <SubmitButton>{product.id ? "Salvar alterações" : "Cadastrar produto"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
