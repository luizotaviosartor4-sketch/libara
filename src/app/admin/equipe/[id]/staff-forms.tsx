"use client";

import { useActionState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import type { ActionState } from "@/lib/actions/result";
import type { StaffRole } from "@/lib/auth/permissions";
import { savePermissionsAction, updateStaffAction } from "../actions";
import { RoleOptions } from "../role-options";

export function ProfileForm({ member, roles, accessLocked }: {
  member: { id: string; full_name: string; phone: string; role: StaffRole; active: boolean };
  roles: StaffRole[];
  accessLocked: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateStaffAction, {});
  const v = state.values ?? { full_name: member.full_name, phone: member.phone, role: member.role, status: member.active ? "active" : "inactive" };
  const err = state.fields ?? {};
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-navy-950">Dados e perfil</h2>
      <form action={action} className="mt-4 space-y-5" noValidate>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <input type="hidden" name="id" value={member.id} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" htmlFor="full_name" error={err.full_name}>
            <Input id="full_name" name="full_name" defaultValue={v.full_name} required aria-invalid={Boolean(err.full_name)} />
          </Field>
          <Field label="Telefone" htmlFor="phone" error={err.phone}>
            <Input id="phone" name="phone" type="tel" defaultValue={v.phone} aria-invalid={Boolean(err.phone)} />
          </Field>
          <Field label="Perfil" htmlFor="role" error={err.role}>
            <Select id="role" name="role" key={`r-${v.role}`} defaultValue={v.role} disabled={Boolean(accessLocked)}>
              <RoleOptions allowed={roles} />
            </Select>
          </Field>
          <Field label="Situação" htmlFor="status" hint={accessLocked ? undefined : "Ao desativar, a pessoa perde o acesso imediatamente"}>
            <Select id="status" name="status" key={`s-${v.status}`} defaultValue={v.status} disabled={Boolean(accessLocked)}>
              <option value="active">Ativo</option>
              <option value="inactive">Desativado</option>
            </Select>
          </Field>
        </div>
        {accessLocked && <p className="text-sm text-neutral-600">{accessLocked}</p>}
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar alterações"}</Button>
      </form>
    </Card>
  );
}

export type PermissionRow = {
  code: string; description: string; byDefault: boolean; choice: "default" | "allow" | "deny"; editable: boolean;
};

export function PermissionsForm({ userId, roleLabel, rows }: { userId: string; roleLabel: string; rows: PermissionRow[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(savePermissionsAction, {});
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-navy-950">Permissões</h2>
      <p className="mt-1 max-w-2xl text-sm text-neutral-600">
        O padrão vem do perfil {roleLabel}. Conceda ou retire permissões só para esta pessoa quando precisar de uma exceção.
      </p>
      <form action={action} className="mt-4 space-y-5">
        <input type="hidden" name="user_id" value={userId} />
        <ul className="divide-y divide-neutral-100">
          {rows.map((r) => (
            <li key={r.code} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor={`perm:${r.code}`} className="text-sm text-neutral-900">{r.description}</label>
              <Select id={`perm:${r.code}`} name={`perm:${r.code}`} key={`${r.code}-${r.choice}-${r.byDefault}`} defaultValue={r.choice}
                disabled={!r.editable} className="py-1.5 sm:w-60">
                <option value="default">Padrão: {r.byDefault ? "permitido" : "sem acesso"}</option>
                <option value="allow">Permitir</option>
                <option value="deny">Não permitir</option>
              </Select>
            </li>
          ))}
        </ul>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && <Alert tone="success">{state.message}</Alert>}
        <Button disabled={pending}>{pending ? "Salvando…" : "Salvar permissões"}</Button>
      </form>
    </Card>
  );
}
