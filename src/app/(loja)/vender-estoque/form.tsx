"use client";

import { startTransition, useActionState } from "react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { ContactFields, PrivacyLink, Sent, Tick, TrackFields } from "@/components/store/lead-fields";
import { IDLE_TIMES } from "@/lib/acquisition";
import type { ActionState } from "@/lib/actions/result";
import { CONDITIONS } from "@/lib/lots";
import { UNITS } from "@/lib/products";
import { supplierFormAction } from "../capture-actions";

export function SupplierForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(supplierFormAction, {});
  const v = state.values ?? {}, err = state.fields ?? {};
  if (state.ok) return <Sent title="Recebemos o seu estoque">A equipe da LIBARA vai analisar e procurar você pelo contato informado. Separe fotos e, se tiver, a lista dos itens: ela será pedida na conversa.</Sent>;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const options = (o: object) => Object.entries(o).map(([k, l]) => <option key={k} value={k}>{l as string}</option>);
  return (
    <Card className="p-5 sm:p-7">
      <h2 className="text-xl font-semibold text-navy-950">Conte o que está parado</h2>
      <p className="mt-1 text-sm text-neutral-600">Leva poucos minutos.</p>
      <form onSubmit={submit} noValidate className="relative mt-5 space-y-7">
        <TrackFields />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        <div className="space-y-4">
          <Field label="O que você tem em estoque" htmlFor="products" error={err.products}>
            <textarea id="products" name="products" rows={3} maxLength={500} defaultValue={v.products} placeholder="Por exemplo: 800 mochilas escolares, 3 modelos" className={inputClass} aria-invalid={Boolean(err.products)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {categories.length > 0 && <Field label="Categoria" htmlFor="category_id" error={err.category_id}><Select id="category_id" name="category_id" defaultValue={v.category_id ?? ""}><option value="">Outra ou não sei</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
            {!categories.length && <input type="hidden" name="category_id" value="" />}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Quantidade" htmlFor="quantity" error={err.quantity}><Input id="quantity" name="quantity" inputMode="decimal" defaultValue={v.quantity} placeholder="800" aria-invalid={Boolean(err.quantity)} /></Field>
              <Field label="Unidade" htmlFor="unit" error={err.unit}><Select id="unit" name="unit" defaultValue={v.unit ?? "un"}>{UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            </div>
            <Field label="Quanto quer receber por tudo (R$)" htmlFor="asked_value" error={err.asked_value} hint="Uma ideia já ajuda. Pode ficar em branco."><Input id="asked_value" name="asked_value" inputMode="decimal" defaultValue={v.asked_value} placeholder="20.000,00" aria-invalid={Boolean(err.asked_value)} /></Field>
            <Field label="Condição" htmlFor="condition" error={err.condition}><Select id="condition" name="condition" defaultValue={v.condition ?? ""}><option value="">Escolha</option>{options(CONDITIONS)}</Select></Field>
            <Field label="Há quanto tempo está parado" htmlFor="idle_time" error={err.idle_time}><Select id="idle_time" name="idle_time" defaultValue={v.idle_time ?? ""}><option value="">Escolha</option>{options(IDLE_TIMES)}</Select></Field>
          </div>
          <Field label="Tem algum lugar onde não pode ser vendido?" htmlFor="resale_note" error={err.resale_note} hint="Opcional. A LIBARA repassa a regra ao lojista, sem dizer o nome da sua empresa."><Input id="resale_note" name="resale_note" maxLength={300} defaultValue={v.resale_note} placeholder="Por exemplo: não vender na internet nem em Caxias do Sul" /></Field>
        </div>
        <div className="space-y-4 border-t border-neutral-100 pt-6"><h3 className="font-semibold text-navy-950">Com quem falamos</h3><ContactFields v={v} err={err} /></div>
        <Tick name="consent" checked={v.consent === "on"} error={err.consent}>Autorizo a LIBARA a falar comigo sobre este estoque. Posso pedir para parar quando quiser. <PrivacyLink /></Tick>
        <Button size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Enviando…" : "Quero uma avaliação"}</Button>
      </form>
    </Card>
  );
}
