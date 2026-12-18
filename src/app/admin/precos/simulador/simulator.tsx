"use client";

import { useActionState } from "react";
import { Card, Field, Input, Select } from "@/components/ui";
import { FormMessage } from "@/components/admin";
import { SubmitButton } from "@/components/admin/submit-button";
import { formatBRL, formatPercent } from "@/lib/utils/format";
import { simulateAction, type SimulationState } from "../actions";

export function Simulator({ customers, defaults }: { customers: { id: string; name: string }[]; defaults: { customer?: string; sku?: string } }) {
  const [state, action] = useActionState<SimulationState, FormData>(simulateAction, {});
  const e = state.errors ?? {};
  const q = state.quote;
  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <Card className="p-6">
        <form action={action} className="space-y-4">
          <Field label="Cliente" htmlFor="customer_id" error={e.customer_id}>
            <Select id="customer_id" name="customer_id" defaultValue={defaults.customer ?? ""} required>
              <option value="">Escolha…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="SKU do produto" htmlFor="sku" error={e.sku}>
            <Input id="sku" name="sku" defaultValue={defaults.sku} required className="uppercase" />
          </Field>
          <Field label="Quantidade" htmlFor="quantity" error={e.quantity}>
            <Input id="quantity" name="quantity" type="number" min={1} defaultValue={1} required />
          </Field>
          <SubmitButton pendingText="Calculando…">Calcular preço</SubmitButton>
          <FormMessage state={state.error ? state : {}} />
        </form>
      </Card>

      <Card className="p-6">
        {!q ? (
          <p className="text-sm text-neutral-500">Escolha um cliente e um produto para ver o preço exatamente como ele verá na loja e no pedido, com cada desconto aplicado.</p>
        ) : (
          <div className="space-y-5">
            <div>
              <p className="text-sm text-neutral-500">{q.customer}</p>
              <h2 className="text-lg font-semibold text-navy-950">{q.product} <span className="text-sm font-normal text-neutral-500">· {q.sku}</span></h2>
            </div>
            <dl className="divide-y divide-neutral-100 text-sm">
              <Row label="Preço de tabela do produto" value={formatBRL(q.base_price)} />
              <Row label={q.from_price_list ? "Preço de lista (tabela personalizada do cliente)" : "Preço de lista"} value={formatBRL(q.list_price)} />
              <Row label="Desconto do nível" value={q.tier_discount ? `− ${formatPercent(q.tier_discount)}` : "—"} />
              <Row label={`Regra de desconto${q.rule_name ? `: ${q.rule_name}` : ""}`} value={q.rule_discount ? `− ${formatPercent(q.rule_discount)}` : "—"} />
              <Row label="Faixa por quantidade" value={q.quantity_discount ? `− ${formatPercent(q.quantity_discount)}` : "—"} />
              <Row label="Desconto total (cascata, com teto)" value={formatPercent(q.total_discount)} strong />
            </dl>
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-neutral-50 p-4">
              <div><p className="text-xs text-neutral-500">Preço unitário</p><p className="text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(q.unit_price)}</p></div>
              <div><p className="text-xs text-neutral-500">Total para {q.quantity} un.</p><p className="text-2xl font-semibold tabular-nums text-navy-950">{formatBRL(q.line_total)}</p></div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-neutral-600">{label}</dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}
