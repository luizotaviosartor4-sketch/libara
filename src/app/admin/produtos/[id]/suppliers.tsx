"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { Factory, Plus } from "lucide-react";
import { Alert, Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import { Sheet } from "@/components/ui/sheet";
import { Toast, type Notice } from "@/components/ui/toast";
import type { ActionState } from "@/lib/actions/result";
import { formatQty } from "@/lib/products";
import { formatBRL } from "@/lib/utils/format";
import type { Option } from "../../aquisicao/options";
import { removeProductSupplierAction, saveProductSupplierAction } from "../actions";

export type ProductSupplier = { id: string; name: string; cost: number | null; sku: string | null; min: number; days: number | null; main: boolean };

export function Suppliers({ productId, name, unit, items, options, canWrite }: {
  productId: string; name: string; unit: string; items: ProductSupplier[]; options: Option[]; canWrite: boolean;
}) {
  const [editing, setEditing] = useState<ProductSupplier | "new" | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const prices = items.flatMap((s) => (s.cost === null ? [] : [s.cost]));
  const best = prices.length > 1 ? Math.min(...prices) : null;
  const free = options.filter((o) => !items.some((s) => s.id === o.id));
  const saved = (text: string) => { setEditing(null); setNotice({ key: Date.now(), text }); };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-navy-950">Fornecedores</h2>
        {canWrite && free.length > 0 && <Button size="sm" variant="outline" onClick={() => setEditing("new")}><Plus aria-hidden className="h-4 w-4" /> Adicionar</Button>}
      </div>
      {items.length ? (
        <ul className="mt-4 space-y-3">
          {items.map((s) => (
            <li key={s.id} className="animate-enter rounded-2xl bg-neutral-50 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/admin/fornecedores/${s.id}`} className="min-w-0 break-words font-medium text-navy-950 hover:underline">{s.name}</Link>
                <span className="shrink-0 font-semibold tabular-nums text-navy-950">{s.cost === null ? "Sem preço" : formatBRL(s.cost)}</span>
              </div>
              <p className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">{s.main && <Badge>Principal</Badge>}{best !== null && s.cost === best && <Badge tone="green">Menor preço</Badge>}</p>
              <div className="mt-2 flex items-end justify-between gap-3 text-neutral-600">
                <span>{[`Mínimo de ${formatQty(s.min, unit)}`, s.days !== null && `entrega em ${s.days} ${s.days === 1 ? "dia" : "dias"}`, s.sku && `código ${s.sku}`].filter(Boolean).join(" · ")}</span>
                {canWrite && <button type="button" onClick={() => setEditing(s)} aria-label={`Editar ${s.name} neste produto`} className="-m-2 p-2 font-medium text-accent-700 hover:underline">Editar</button>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-3 py-4 text-sm text-neutral-600"><Factory aria-hidden className="h-5 w-5 shrink-0 text-neutral-400" />
          <span>Nenhum fornecedor ligado a este produto.{canWrite && !options.length && <> <Link href="/admin/fornecedores/novo" className="font-medium text-accent-700 hover:underline">Cadastrar fornecedor</Link></>}</span></p>
      )}
      {editing && <SupplierSheet productId={productId} name={name} item={editing === "new" ? null : editing} options={free} onClose={() => setEditing(null)} onSaved={saved} />}
      <Toast notice={notice} onClose={() => setNotice(null)} />
    </Card>
  );
}

function SupplierSheet({ productId, name, item, options, onClose, onSaved }: {
  productId: string; name: string; item: ProductSupplier | null; options: Option[]; onClose: () => void; onSaved: (text: string) => void;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProductSupplierAction, {});
  const [removing, startRemove] = useTransition();
  const [error, setError] = useState("");
  const err = state.fields ?? {};
  useEffect(() => { if (state.ok) onSaved(state.message!); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps -- só quando salva
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const remove = () => startRemove(async () => {
    const result = await removeProductSupplierAction(productId, item!.id).catch((): ActionState => ({ error: "Sem conexão. Nada foi alterado." }));
    startRemove(() => { if (result.error) setError(result.error); else onSaved(result.message!); });
  });
  const num = (n: number | null | undefined, digits = 0) => (n == null ? "" : Number(n).toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits || 3 }));
  return (
    <Sheet title={item ? item.name : "Fornecedor do produto"} subtitle={name} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {(state.error || error) && <Alert tone="error">{state.error || error}</Alert>}
        <input type="hidden" name="product_id" value={productId} />
        {item ? <input type="hidden" name="supplier_id" value={item.id} /> : (
          <Field label="Fornecedor" htmlFor="supplier_id" error={err.supplier_id}>
            <Select id="supplier_id" name="supplier_id" defaultValue="" aria-invalid={Boolean(err.supplier_id)}><option value="">Escolha</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
          </Field>
        )}
        <Field label="Preço que ele cobra (R$)" htmlFor="cost_price" error={err.cost_price}>
          <Input id="cost_price" name="cost_price" inputMode="decimal" placeholder="60,00" defaultValue={num(item?.cost, 2)} aria-invalid={Boolean(err.cost_price)} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Compra mínima" htmlFor="min_quantity" error={err.min_quantity}><Input id="min_quantity" name="min_quantity" inputMode="decimal" placeholder="1" defaultValue={num(item?.min)} aria-invalid={Boolean(err.min_quantity)} /></Field>
          <Field label="Entrega (dias)" htmlFor="lead_time_days" error={err.lead_time_days}><Input id="lead_time_days" name="lead_time_days" inputMode="numeric" maxLength={3} placeholder="7" defaultValue={item?.days ?? ""} aria-invalid={Boolean(err.lead_time_days)} /></Field>
        </div>
        <Field label="Código no fornecedor" htmlFor="supplier_sku" error={err.supplier_sku} hint="Opcional."><Input id="supplier_sku" name="supplier_sku" maxLength={60} defaultValue={item?.sku ?? ""} /></Field>
        {item?.main ? <><input type="hidden" name="is_preferred" value="on" /><p className="text-sm text-neutral-600">É o fornecedor principal deste produto.</p></> : (
          <label className="flex items-center gap-3 text-sm font-medium text-neutral-800"><input type="checkbox" name="is_preferred" className="h-5 w-5 accent-accent-600" /> Usar como fornecedor principal</label>
        )}
        <Button size="lg" className="w-full" disabled={pending || removing}>{pending ? "Salvando…" : "Salvar"}</Button>
        {item && <Button type="button" variant="ghost" className="w-full" disabled={pending || removing} onClick={remove}>{removing ? "Retirando…" : "Retirar deste produto"}</Button>}
      </form>
    </Sheet>
  );
}
