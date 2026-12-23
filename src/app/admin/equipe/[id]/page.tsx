import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Alert } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { assignableRoles } from "@/lib/auth/assignable-roles";
import { isFullAccessRole, PERMISSIONS, STAFF_ROLE_LABEL, type StaffRole } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { PermissionsForm, ProfileForm, type PermissionRow } from "./staff-forms";

export const metadata: Metadata = { title: "Gerenciar acesso" };

export default async function StaffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff("staff.manage");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [member, catalog, defaults, overrides, roles] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, staff_role, is_active").eq("id", id).eq("kind", "staff").maybeSingle(),
    supabase.from("permissions").select("code, module, description"),
    supabase.from("role_permissions").select("role, permission_code"),
    supabase.from("user_permissions").select("permission_code, granted").eq("user_id", id),
    assignableRoles(),
  ]);
  for (const r of [member, catalog, defaults, overrides]) if (r.error) throw new Error(r.error.message);
  if (!member.data) notFound();

  const m = member.data;
  const role = m.staff_role as StaffRole;
  const isSelf = m.id === session.userId;
  const actorFull = isFullAccessRole(session.profile.staff_role);
  const targetFull = isFullAccessRole(role);

  const byDefault = new Set(defaults.data!.filter((d) => d.role === role).map((d) => d.permission_code));
  const override = new Map(overrides.data!.map((o) => [o.permission_code, o.granted]));
  const order = (code: string) => (PERMISSIONS as readonly string[]).indexOf(code);
  const rows: PermissionRow[] = catalog.data!
    .sort((a, b) => order(a.code) - order(b.code))
    .map((p) => ({
      code: p.code,
      description: p.description,
      byDefault: byDefault.has(p.code),
      choice: override.has(p.code) ? (override.get(p.code) ? "allow" : "deny") : "default",
      editable: actorFull || session.permissions.some((own) => own === p.code),
    }));

  return (
    <div className="space-y-6">
      <Link href="/admin/equipe/pessoas" className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para a equipe</Link>
      <PageHeader title={m.full_name || String(m.email)} description={`${m.email} · ${STAFF_ROLE_LABEL[role]}`} />
      <ProfileForm
        member={{ id: m.id, full_name: m.full_name, phone: formatPhone(m.phone ?? ""), role, active: m.is_active }}
        roles={roles.includes(role) ? roles : [role, ...roles]}
        accessLocked={isSelf ? "Você não pode mudar o próprio perfil ou situação." : !actorFull && targetFull ? "Somente o CEO ou um administrador altera este acesso." : null}
      />
      {targetFull ? (
        <Alert title="Acesso total">Este perfil tem todas as permissões, sem exceções individuais.</Alert>
      ) : isSelf ? (
        <Alert title="Suas permissões">Peça ao CEO para alterar as suas próprias permissões.</Alert>
      ) : (
        <PermissionsForm userId={m.id} roleLabel={STAFF_ROLE_LABEL[role]} rows={rows} />
      )}
    </div>
  );
}
