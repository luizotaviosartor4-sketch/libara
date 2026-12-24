"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Input } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import { saveTiersAction, type TierInput } from "../actions";

/** Condições de cada nível de cliente. O nível de cada lojista é escolhido na ficha dele. */
export function TiersForm({ initial }: { initial: TierInput[] }) {
  const [rows, setRows] = useState(initial);
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const err = state.fields ?? {};
  const cell = (i: number, key: "discount" | "min" | "days", label: string, placeholder: string) => (
    <label className="block min-w-0">
      <span className="text-xs text-neutral-600">{label}</span>
      <Input inputMode="decimal" autoComplete="off" aria-label={`${label}, ${rows[i]!.name}`} placeholder={placeholder} value={rows[i]![key]} aria-invalid={Boolean(err[`${i}.${key}`])} className="mt-1"
        onChange={(e) => { setState({}); setRows((all) => all.map((r, k) => (k === i ? { ...r, [key]: e.target.value } : r))); }} />
      {err[`${i}.${key}`] && <span className="mt-1 block text-xs font-medium text-red-600">{err[`${i}.${key}`]}</span>}
    </label>
  );
  return (
    <Card className="max-w-2xl p-5 sm:p-6">
      <h2 className="font-semibold text-navy-950">Preço por nível de cliente</h2>
      <p className="mt-1 text-sm leading-relaxed text-neutral-600">O desconto vale sobre o preço de tabela, na loja e nas propostas. O nível de cada lojista é escolhido na ficha dele, no CRM.</p>
      <form noValidate className="mt-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveTiersAction(rows).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." })); start(() => setState(r)); }); }}>
        {state.error && <Alert tone="error" className="mb-4">{state.error}</Alert>}
        {state.ok && <Alert tone="success" className="mb-4">{state.message}</Alert>}
        <ul className="divide-y divide-neutral-100 border-y border-neutral-100">
          {rows.map((t, i) => (
            <li key={t.id} className="py-4"><p className="font-medium text-navy-950">{t.name}</p>
              <div className="mt-2 grid grid-cols-3 gap-3">{cell(i, "discount", "Desconto (%)", "0")}{cell(i, "min", "Mínimo (R$)", "Geral")}{cell(i, "days", "Prazo (dias)", "0")}</div></li>
          ))}
        </ul>
        <Button className="mt-5" disabled={pending}>{pending ? "Salvando…" : "Salvar níveis"}</Button>
      </form>
    </Card>
  );
}
