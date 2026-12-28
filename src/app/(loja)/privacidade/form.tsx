"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, Card, Field, Input, inputClass, Select } from "@/components/ui";
import { Sent, TrackFields } from "@/components/store/lead-fields";
import { PRIVACY_KINDS, type PrivacyKind } from "@/lib/acquisition";
import type { ActionState } from "@/lib/actions/result";
import { privacyFormAction } from "../capture-actions";

export function PrivacyForm({ start }: { start: PrivacyKind }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(privacyFormAction, {});
  const [kind, setKind] = useState<PrivacyKind>(start);
  const v = state.values ?? {}, err = state.fields ?? {};
  if (state.ok) return <Sent title="Pedido registrado">{state.message}</Sent>;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  return (
    <Card className="p-5 sm:p-7">
      <h2 className="text-xl font-semibold text-navy-950">Fazer um pedido sobre seus dados</h2>
      <p className="mt-1 text-sm text-neutral-600">Não precisa ter conta.</p>
      <form onSubmit={submit} noValidate className="relative mt-5 space-y-4">
        <TrackFields />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Field label="O que você quer" htmlFor="kind" error={err.kind}><Select id="kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as PrivacyKind)}>{Object.entries(PRIVACY_KINDS).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</Select></Field>
        <Field label="Seu e-mail ou telefone com DDD" htmlFor="contact" error={err.contact} hint="O mesmo que a LIBARA usou para falar com você."><Input id="contact" name="contact" autoComplete="off" defaultValue={v.contact} aria-invalid={Boolean(err.contact)} /></Field>
        <Field label={kind === "opt_out" ? "Seu nome (opcional)" : "Seu nome"} htmlFor="name" error={err.name}><Input id="name" name="name" autoComplete="name" maxLength={120} defaultValue={v.name} aria-invalid={Boolean(err.name)} /></Field>
        {kind === "opt_out" ? <input type="hidden" name="message" value="" /> : <Field label="Detalhes (opcional)" htmlFor="message" error={err.message}><textarea id="message" name="message" rows={3} maxLength={1000} defaultValue={v.message} className={inputClass} /></Field>}
        <Button size="lg" disabled={pending} className="w-full sm:w-auto">{pending ? "Enviando…" : "Enviar pedido"}</Button>
      </form>
    </Card>
  );
}
