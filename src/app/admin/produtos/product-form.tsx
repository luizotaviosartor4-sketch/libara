"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { formatPercent, grossMargin, UNITS } from "@/lib/products";
import { cn, formatBRL } from "@/lib/utils/format";
import type { Option } from "../aquisicao/options";
import { saveProductAction } from "./actions";

export function ProductForm({ id, initial = {}, categories, brands, suppliers, cost: costMode, costHint = "Média calculada pelas entradas de compra.", back }: {
  id?: string; initial?: Record<string, string>; categories: Option[]; brands: string[]; back: string;
  /** Ausente: a pessoa não pode escolher fornecedor (ou é edição, feita na ficha). */
  suppliers?: Option[];
  /** "hidden": sem acesso a custo. "locked": já calculado pelas compras. */
  cost: "edit" | "locked" | "hidden";
  /** De onde vem o custo travado. */
  costHint?: string;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProductAction, {});
  const [price, setPrice] = useState(initial.base_price ?? "");
  const [cost, setCost] = useState(initial.cost ?? "");
  const err = state.fields ?? {};
  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> & { hint?: string; wide?: boolean } = {}) => {
    const { hint, wide, ...rest } = props;
    return (
      <Field label={label} htmlFor={name} error={err[name]} hint={hint} className={wide ? "sm:col-span-2" : undefined}>
        <Input id={name} name={name} aria-invalid={Boolean(err[name])} {...(!("value" in rest) && { defaultValue: initial[name] })} {...rest} />
      </Field>
    );
  };
  // Envio manual: com action={...} o React reiniciaria os campos quando há erro.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
      {id && <input type="hidden" name="id" value={id} />}
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Produto</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("name", "Nome (obrigatório)", { maxLength: 200, placeholder: "Tênis casual preto", wide: true })}
          {text("sku", "Código (SKU)", { maxLength: 40, autoCapitalize: "characters", autoComplete: "off", hint: id ? undefined : "Em branco, o sistema cria um." })}
          <div>
            <Field label="Categoria" htmlFor="category_id" error={err.category_id}>
              <Select id="category_id" name="category_id" defaultValue={initial.category_id ?? ""}>
                <option value="">Sem categoria</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            {!categories.length && <p className="mt-1 text-xs text-neutral-600">Nenhuma categoria ainda. <Link href="/admin/configuracoes/categorias" className="font-medium text-accent-700 hover:underline">Cadastrar categorias</Link></p>}
          </div>
          {text("brand", "Marca", { maxLength: 80, list: "marcas", autoComplete: "off", hint: "Escolha uma ou escreva uma nova.", wide: true })}
          <datalist id="marcas">{brands.map((b) => <option key={b} value={b} />)}</datalist>
          {text("short_description", "Resumo", { maxLength: 200, placeholder: "Uma frase sobre o produto", wide: true })}
          <Field label="Descrição" htmlFor="description" error={err.description} className="sm:col-span-2">
            <textarea id="description" name="description" rows={3} maxLength={4000} defaultValue={initial.description} placeholder="Material, tamanhos, cores" className={inputClass} />
          </Field>
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Preço e custo</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {suppliers && (
            <Field label="Fornecedor principal" htmlFor="supplier_id" className="sm:col-span-2" hint={suppliers.length ? undefined : "Nenhum fornecedor cadastrado. Dá para ligar depois, na ficha."}>
              <Select id="supplier_id" name="supplier_id" defaultValue=""><option value="">Não informado</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            </Field>
          )}
          {costMode === "edit" && text("cost", "Custo (R$)", { inputMode: "decimal", placeholder: "60,00", value: cost, onChange: (e) => setCost(e.target.value) })}
          {costMode === "locked" && (
            <Field label="Custo (R$)" htmlFor="cost-locked" hint={costHint}><Input id="cost-locked" value={initial.cost} disabled /></Field>
          )}
          {text("base_price", "Preço de venda (R$, obrigatório)", { inputMode: "decimal", placeholder: "100,00", value: price, onChange: (e) => setPrice(e.target.value) })}
          {costMode !== "hidden" && <Margin price={parseMoney(price)} cost={parseMoney(cost)} />}
          {text("suggested_retail_price", "Preço sugerido para o lojista vender (R$)", { inputMode: "decimal", placeholder: "180,00", hint: "Opcional.", wide: true })}
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Venda e estoque</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Vendido por" htmlFor="unit" error={err.unit}>
            <Select id="unit" name="unit" defaultValue={initial.unit ?? "un"}>{UNITS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</Select>
          </Field>
          {text("min_order_qty", "Quantidade mínima por pedido", { inputMode: "decimal", placeholder: "1" })}
          {text("min_stock", "Avisar quando o estoque chegar a", { inputMode: "decimal", placeholder: "0" })}
          {text("ean", "Código de barras", { inputMode: "numeric", placeholder: "7891000315507" })}
          {text("ncm", "NCM", { inputMode: "numeric", placeholder: "6404.11.00", hint: "Usado na nota fiscal. Peça ao contador." })}
        </div>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={pending}>{pending ? "Salvando…" : id ? "Salvar alterações" : "Cadastrar produto"}</Button>
        <ButtonLink href={back} size="lg" variant="ghost">Cancelar</ButtonLink>
      </div>
    </form>
  );
}

/** Conta ao vivo: quanto sobra de cada venda. */
export function Margin({ price, cost }: { price: number | null; cost: number | null }) {
  const margin = grossMargin(price, cost);
  const loss = margin !== null && margin <= 0;
  return (
    <div aria-live="polite" className={cn("rounded-2xl p-4 transition-colors duration-300 sm:col-span-2", loss ? "bg-red-50" : margin === null ? "bg-neutral-50" : "bg-accent-50")}>
      {margin === null ? <p className="text-sm text-neutral-600">Preencha custo e preço para ver a margem.</p> : (
        <>
          <div className="flex items-end justify-between gap-3">
            <p className="text-sm text-neutral-700">{loss ? "Você não ganha nesta venda" : "Você ganha por venda"}<span className={cn("block text-xl font-semibold tabular-nums", loss ? "text-red-700" : "text-navy-950")}>{formatBRL(price! - cost!)}</span></p>
            <p className="text-right text-sm text-neutral-700">Margem bruta<span className={cn("block text-xl font-semibold tabular-nums", loss ? "text-red-700" : "text-navy-950")}>{formatPercent(margin)}</span></p>
          </div>
          <div aria-hidden className={cn("mt-3 h-2 overflow-hidden rounded-r", loss ? "bg-red-100" : "bg-white")}><div className="h-full rounded-r bg-chart transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, margin))}%` }} /></div>
        </>
      )}
    </div>
  );
}
