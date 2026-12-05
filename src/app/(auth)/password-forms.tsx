"use client";

import { useActionState } from "react";
import { Alert, Button, ButtonLink, Field, Input } from "@/components/ui";
import { requestPasswordResetAction, updatePasswordAction, type FormState } from "./actions";

export function PasswordForms({ mode, home }: { mode: "request" | "update"; home?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    mode === "request" ? requestPasswordResetAction : updatePasswordAction,
    {},
  );

  if (state.success) {
    return (
      <div className="mt-8 space-y-6">
        <Alert tone="success">{state.success}</Alert>
        {mode === "update" && home && <ButtonLink href={home}>Continuar</ButtonLink>}
      </div>
    );
  }

  return (
    <form action={action} className="mt-8 space-y-5" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {mode === "request" ? (
        <Field label="E-mail" htmlFor="email" error={state.fields?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required aria-invalid={Boolean(state.fields?.email)} />
        </Field>
      ) : (
        <>
          <Field label="Nova senha" htmlFor="password" error={state.fields?.password} hint="Mínimo 8 caracteres, com letras e números">
            <Input id="password" name="password" type="password" autoComplete="new-password" required aria-invalid={Boolean(state.fields?.password)} />
          </Field>
          <Field label="Confirmar senha" htmlFor="password_confirm" error={state.fields?.password_confirm}>
            <Input id="password_confirm" name="password_confirm" type="password" autoComplete="new-password" required />
          </Field>
        </>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Enviando…" : mode === "request" ? "Enviar link" : "Salvar nova senha"}
      </Button>
    </form>
  );
}
