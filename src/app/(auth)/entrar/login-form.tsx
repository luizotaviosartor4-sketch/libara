"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { BrandLoading } from "@/components/layout/brand-loading";
import { signInAction, type FormState } from "../actions";

export function LoginForm({ next, linkError }: { next?: string; linkError?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, {});

  return (
    <form action={action} className="mt-8 space-y-5" noValidate>
      {pending && <BrandLoading />}
      {(state.error || linkError) && <Alert tone="error">{state.error ?? linkError}</Alert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-mail" htmlFor="email" error={state.fields?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus
          defaultValue={String(state.values?.email ?? "")}
          aria-invalid={Boolean(state.fields?.email)} />
      </Field>
      <Field label="Senha" htmlFor="password" error={state.fields?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required
          aria-invalid={Boolean(state.fields?.password)} />
      </Field>
      <div className="flex justify-end">
        <Link href="/recuperar-senha" className="text-sm font-medium text-accent-700 hover:underline">
          Esqueci minha senha
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
