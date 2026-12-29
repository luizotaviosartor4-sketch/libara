"use client";

import { startTransition, useActionState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { ContactFields, PrivacyLink, Sent, Tick, TrackFields } from "@/components/store/lead-fields";
import type { ActionState } from "@/lib/actions/result";
import { CHANNELS } from "@/lib/match/match";
import { buyerFormAction } from "../capture-actions";

export function BuyerForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(buyerFormAction, {});
  const v = state.values ?? {}, err = state.fields ?? {};
  if (state.ok) return <Sent title="Pronto, recebemos seu perfil">Quando houver mercadoria que combine com a sua loja, a equipe da LIBARA procura você pelo contato informado.</Sent>;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-7">
      <h2 className="text-xl font-semibold text-navy-950">Receba oportunidades para a sua loja</h2>
      <p className="mt-1 text-sm text-neutral-600">Diga o que você compra. A LIBARA avisa quando aparecer algo que combine.</p>
      <form onSubmit={submit} noValidate className="relative mt-5 space-y-7">
        <TrackFields />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {Object.keys(err).length > 0 && <Alert tone="error">Revise os campos destacados.</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {categories.length > 0 ? <Field label="Categoria que mais compra" htmlFor="category_id" error={err.category_id}><Select id="category_id" name="category_id" defaultValue={v.category_id ?? ""}><option value="">Várias ou outra</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field> : <input type="hidden" name="category_id" value="" />}
          <Field label="O que você procura" htmlFor="products" error={err.products}><Input id="products" name="products" maxLength={500} defaultValue={v.products} placeholder="Cadernos, mochilas, canetas…" aria-invalid={Boolean(err.products)} /></Field>
          <Field label="Quanto investe por compra (R$)" htmlFor="budget" error={err.budget}><Input id="budget" name="budget" inputMode="decimal" defaultValue={v.budget} placeholder="3.000,00" aria-invalid={Boolean(err.budget)} /></Field>
          <Field label="Onde você vende" htmlFor="channel" error={err.channel}><Select id="channel" name="channel" defaultValue={v.channel ?? ""}><option value="">Escolha</option>{Object.entries(CHANNELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        </div>
        <div className="space-y-4 border-t border-neutral-100 pt-6"><h3 className="font-semibold text-navy-950">Sua loja</h3><ContactFields v={v} err={err} /></div>
        <div className="space-y-3">
          <Tick name="consent" checked={v.consent === "on"} error={err.consent}>Autorizo a LIBARA a falar comigo sobre este cadastro. Posso pedir para parar quando quiser. <PrivacyLink /></Tick>
          <Tick name="alerts" checked={v.alerts === "on"}>Quero ser avisado quando houver mercadoria que combine com a minha loja (opcional).</Tick>
        </div>
        <Button size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Enviando…" : "Enviar meu perfil"}</Button>
      </form>
    </Card>
  );
}
