"use client";

import { useActionState, useState } from "react";
import { Alert, Button, ButtonLink, Card, Field, Input, Select } from "@/components/ui";
import { STAFF_ROLE_DESCRIPTION, type StaffRole } from "@/lib/auth/permissions";
import { createStaffAction, type NewStaffState } from "../actions";
import { RoleOptions } from "../role-options";

export function NewStaffForm({ roles }: { roles: StaffRole[] }) {
  const [state, action, pending] = useActionState<NewStaffState, FormData>(createStaffAction, {});
  const [role, setRole] = useState<StaffRole | "">("");
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  const v = state.values ?? {};
  const err = state.fields ?? {};

  if (state.created) {
    const { name, email, password } = state.created;
    return (
      <Card className="max-w-xl space-y-5 p-6">
        <Alert tone="success" title={`Acesso de ${name} criado`}>
          Anote a senha provisória agora: ela não será exibida novamente. Envie por um canal seguro.
        </Alert>
        <dl className="space-y-3 text-sm">
          <div><dt className="text-neutral-600">E-mail</dt><dd className="font-medium">{email}</dd></div>
          <div><dt className="text-neutral-600">Senha provisória</dt><dd className="break-all font-mono text-base" data-testid="temp-password">{password}</dd></div>
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" onClick={() =>
            navigator.clipboard.writeText(password).then(() => setCopied("ok"), () => setCopied("fail"))}>
            Copiar senha
          </Button>
          <ButtonLink href="/admin/equipe/pessoas">Concluir</ButtonLink>
          <span role="status" className="text-sm text-neutral-600">
            {copied === "ok" ? "Senha copiada." : copied === "fail" ? "Não foi possível copiar. Selecione o texto." : ""}
          </span>
        </div>
      </Card>
    );
  }

  return (
    <Card className="max-w-xl p-6">
      <form action={action} className="space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Field label="Nome completo" htmlFor="full_name" error={err.full_name}>
          <Input id="full_name" name="full_name" defaultValue={v.full_name} required aria-invalid={Boolean(err.full_name)} />
        </Field>
        <Field label="E-mail" htmlFor="email" error={err.email}>
          <Input id="email" name="email" type="email" defaultValue={v.email} required aria-invalid={Boolean(err.email)} />
        </Field>
        <Field label="Telefone (opcional)" htmlFor="phone" error={err.phone}>
          <Input id="phone" name="phone" type="tel" defaultValue={v.phone} aria-invalid={Boolean(err.phone)} />
        </Field>
        <Field label="Perfil" htmlFor="role" error={err.role} hint={role ? STAFF_ROLE_DESCRIPTION[role] : "Define o que a pessoa pode ver e fazer"}>
          {/* key: o React limpa o formulário após a ação; remontar mantém a escolha. */}
          <Select id="role" name="role" key={`role-${v.role ?? ""}`} defaultValue={v.role ?? ""} required
            onChange={(e) => setRole(e.target.value as StaffRole)} aria-invalid={Boolean(err.role)}>
            <option value="" disabled>Escolha um perfil</option>
            <RoleOptions allowed={roles} />
          </Select>
        </Field>
        <Button disabled={pending}>{pending ? "Criando…" : "Criar acesso"}</Button>
      </form>
    </Card>
  );
}
