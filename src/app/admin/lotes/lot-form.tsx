"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Chips } from "@/components/ui/chips";
import { CHANNELS } from "@/lib/match/match";
import type { ActionState } from "@/lib/actions/result";
import { CONDITIONS, EVIDENCE, FREIGHTS } from "@/lib/lots";
import { UNITS } from "@/lib/products";
import { UF } from "@/lib/validation/uf";
import type { Option } from "../aquisicao/options";
import { saveLotAction } from "./actions";

export function LotForm({ id, initial = {}, categories, suppliers, back }: { id?: string; initial?: Record<string, string>; categories: Option[]; suppliers: Option[]; back: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveLotAction, {});
  const err = state.fields ?? {};
  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> & { hint?: string; wide?: boolean } = {}) => {
    const { hint, wide, ...rest } = props;
    return (
      <Field label={label} htmlFor={name} error={err[name]} hint={hint} className={wide ? "sm:col-span-2" : undefined}>
        <Input id={name} name={name} aria-invalid={Boolean(err[name])} defaultValue={initial[name]} {...rest} />
      </Field>
    );
  };
  const area = (name: string, label: string, max: number, placeholder: string, hint?: string) => (
    <Field label={label} htmlFor={name} error={err[name]} hint={hint} className="sm:col-span-2">
      <textarea id={name} name={name} rows={3} maxLength={max} defaultValue={initial[name]} placeholder={placeholder} className={inputClass} />
    </Field>
  );
  const pick = (name: string, label: string, options: [string, string][], blank: string | null, extra: { hint?: string; wide?: boolean } = {}) => (
    <Field label={label} htmlFor={name} error={err[name]} hint={extra.hint} className={extra.wide ? "sm:col-span-2" : undefined}>
      <Select id={name} name={name} defaultValue={initial[name] ?? (blank === null ? options[0]![0] : "")} aria-invalid={Boolean(err[name])}>
        {blank !== null && <option value="">{blank}</option>}
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </Select>
    </Field>
  );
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
        <h2 className="font-semibold text-navy-950">Mercadoria</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("title", "Nome (obrigatório)", { maxLength: 200, placeholder: "Tênis casual, coleção passada", wide: true })}
          <div className="sm:col-span-2">
            {pick("supplier_id", "Fornecedor (obrigatório)", suppliers.map((s) => [s.id, s.name]), "Escolha o fornecedor")}
            {!suppliers.length && <p className="mt-1 text-xs text-neutral-600">Nenhum fornecedor ativo. <Link href="/admin/fornecedores/novo" className="font-medium text-accent-700 hover:underline">Cadastrar fornecedor</Link></p>}
          </div>
          {pick("category_id", "Categoria", categories.map((c) => [c.id, c.name]), "Escolha")}
          {pick("condition", "Condição", Object.entries(CONDITIONS), "Escolha")}
          {area("description", "Descrição", 4000, "Material, tamanhos, cores e o que vem na caixa")}
          {text("brand", "Marca", { maxLength: 100 })}
          {text("sku", "Código do fornecedor", { maxLength: 60, autoComplete: "off" })}
          {text("gtin", "Código de barras", { inputMode: "numeric", placeholder: "7891000315507" })}
          {text("batch_code", "Número do lote", { maxLength: 60, hint: "O que vem escrito na embalagem." })}
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Quantidade e preço</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("quantity", "Quantidade disponível", { inputMode: "decimal", placeholder: "500" })}
          {pick("unit", "Unidade", UNITS.map(([code, label]) => [code, label]), null)}
          {text("asking_price", "Preço pedido por unidade (R$)", { inputMode: "decimal", placeholder: "40,00" })}
          {text("min_price", "Menor preço aceito por unidade (R$)", { inputMode: "decimal", placeholder: "35,00", hint: "Só a equipe vê." })}
          {text("min_order_qty", "Pedido mínimo", { inputMode: "decimal", placeholder: "50" })}
          {text("payment_terms", "Pagamento", { maxLength: 200, placeholder: "À vista ou 30 dias" })}
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Local, frete e prazos</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {text("city", "Cidade onde está", { maxLength: 100 })}
          {pick("state", "Estado", UF.map((u) => [u, u]), "Escolha")}
          {pick("freight", "Frete", Object.entries(FREIGHTS), "Não informado")}
          {text("freight_notes", "Detalhes do frete", { maxLength: 300, placeholder: "Peso, volumes, horário de retirada" })}
          {text("available_until", "Disponível até", { type: "date" })}
          {text("stock_since", "Parado em estoque desde", { type: "date" })}
        </div>
      </Card>
      <Card className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="font-semibold text-navy-950">Regra de revenda</h2>
          <p className="mt-1 text-sm text-neutral-600">Marque só o que o fornecedor pediu. O lojista lê e aceita antes de comprar, sem saber quem é o fornecedor. Quem está num lugar proibido não consegue comprar.</p>
        </div>
        <Chips name="blocked_channels" legend="Onde o lojista não pode revender" options={Object.entries(CHANNELS)} chosen={(initial.blocked_channels ?? "").split(",")} error={err.blocked_channels} />
        <Field label="Cidades onde não pode vender" htmlFor="blocked_cities" error={err.blocked_cities} hint="Separe por vírgula, sempre com o estado.">
          <Input id="blocked_cities" name="blocked_cities" aria-invalid={Boolean(err.blocked_cities)} defaultValue={initial.blocked_cities} placeholder="Caxias do Sul/RS, Joinville/SC" />
        </Field>
        <Chips name="blocked_states" legend="Estados onde não pode vender" options={UF.map((u) => [u, u] as const)} chosen={(initial.blocked_states ?? "").split(",")} error={err.blocked_states} />
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-semibold text-navy-950">Comprovação e exigências</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {pick("evidence", "O que sabemos do estoque", Object.entries(EVIDENCE).map(([k, v]) => [k, v.label]), null, { wide: true, hint: "Só marque “Estoque confirmado” se alguém da equipe viu a mercadoria ou recebeu foto, nota ou relatório." })}
          {text("manufactured_on", "Fabricação", { type: "date" })}
          {text("expires_on", "Validade", { type: "date" })}
          {text("certification", "Certificação", { maxLength: 300, placeholder: "Inmetro, Anvisa, Anatel" })}
          {text("warranty", "Garantia", { maxLength: 300, placeholder: "90 dias com o fabricante" })}
          {area("restrictions", "Outras restrições", 1000, "Retirar a etiqueta, não anunciar com a marca", "O lojista vê.")}
          {area("legal_issue", "Impedimento legal", 500, "Falta o registro obrigatório na Anvisa", "Preencha só se existir. O lote não pode ser publicado enquanto houver impedimento.")}
          {area("notes", "Observações da equipe", 2000, "O que ficou combinado com o fornecedor")}
        </div>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" disabled={pending}>{pending ? "Salvando…" : id ? "Salvar lote" : "Salvar rascunho"}</Button>
        <ButtonLink href={back} size="lg" variant="outline">Cancelar</ButtonLink>
      </div>
    </form>
  );
}
