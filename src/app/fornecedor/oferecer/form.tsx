"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Tick } from "@/components/store/lead-fields";
import type { ActionState } from "@/lib/actions/result";
import { parseMoney } from "@/lib/crm/leads";
import { CONDITIONS } from "@/lib/lots";
import { parseQty, UNITS } from "@/lib/products";
import { formatBRL } from "@/lib/utils/format";
import { offerLotAction } from "../actions";

export function OfferForm({ categories, today }: { categories: { id: string; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(offerLotAction, {});
  const v = state.values ?? {}, err = state.fields ?? {};
  const [quantity, setQuantity] = useState(""), [price, setPrice] = useState("");
  const total = (parseQty(quantity) || 0) * (parseMoney(price) || 0);
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-7">
      <form onSubmit={submit} noValidate className="space-y-4">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        <Field label="O que é a mercadoria" htmlFor="title" error={err.title}><Input id="title" name="title" maxLength={200} defaultValue={v.title} placeholder="Por exemplo: mochila escolar, 3 modelos" aria-invalid={Boolean(err.title)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantidade" htmlFor="quantity" error={err.quantity}><Input id="quantity" name="quantity" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="800" aria-invalid={Boolean(err.quantity)} /></Field>
            <Field label="Unidade" htmlFor="unit" error={err.unit}><Select id="unit" name="unit" defaultValue={v.unit ?? "un"}>{UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          </div>
          <Field label="Quanto quer receber por unidade (R$)" htmlFor="asking_price" error={err.asking_price}><Input id="asking_price" name="asking_price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="25,00" aria-invalid={Boolean(err.asking_price)} /></Field>
          <Field label="Condição" htmlFor="condition" error={err.condition}><Select id="condition" name="condition" defaultValue={v.condition ?? ""} aria-invalid={Boolean(err.condition)}><option value="">Escolha</option>{Object.entries(CONDITIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          {categories.length > 0 ? <Field label="Categoria" htmlFor="category_id" error={err.category_id}><Select id="category_id" name="category_id" defaultValue={v.category_id ?? ""}><option value="">Outra ou não sei</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field> : <input type="hidden" name="category_id" value="" />}
        </div>
        {total > 0 && <p aria-live="polite" className="animate-enter rounded-xl bg-orange-50 px-3 py-2.5 text-sm font-medium tabular-nums text-orange-900">{formatBRL(total)} se vender tudo</p>}
        <Field label="Detalhes" htmlFor="description" error={err.description} hint="Opcional. Marca, tamanhos, cores, modelos."><textarea id="description" name="description" rows={3} maxLength={4000} defaultValue={v.description} className={inputClass} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Disponível até" htmlFor="available_until" error={err.available_until} hint="Se ainda não souber, deixe em branco."><Input id="available_until" name="available_until" type="date" min={today} defaultValue={v.available_until} aria-invalid={Boolean(err.available_until)} /></Field>
          <Field label="Onde não pode ser vendido" htmlFor="resale_note" error={err.resale_note} hint="Opcional. O lojista recebe a regra, sem o seu nome."><Input id="resale_note" name="resale_note" maxLength={300} defaultValue={v.resale_note} placeholder="Por exemplo: não vender na internet" /></Field>
        </div>
        <div className="border-t border-neutral-100 pt-5"><Tick name="authorized" checked={v.authorized === "on"} error={err.authorized}>A mercadoria é minha e autorizo a LIBARA a oferecê-la a lojistas a partir do valor que pedi.</Tick></div>
        <Button size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Enviando…" : "Enviar para análise"}</Button>
        <p className="text-sm text-neutral-600">Depois de enviar, você coloca as fotos. O envio não garante a venda.</p>
      </form>
    </Card>
  );
}
