import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { TeamTabs } from "../team-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { STAFF_ROLE_DESCRIPTION, STAFF_ROLE_LABEL, STAFF_ROLES, type StaffRole } from "@/lib/auth/permissions";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Equipe" };

type Member = { id: string; full_name: string; email: string; phone: string | null; staff_role: StaffRole; is_active: boolean };

export default async function TeamPage() {
  const session = await requireStaff();
  const manages = can(session, "staff.manage");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles").select("id, full_name, email, phone, staff_role, is_active").eq("kind", "staff");
  if (error) throw new Error(error.message);

  const members = (data as Member[]).sort((a, b) =>
    Number(b.is_active) - Number(a.is_active)
    || STAFF_ROLES.indexOf(a.staff_role) - STAFF_ROLES.indexOf(b.staff_role)
    || a.full_name.localeCompare(b.full_name, "pt-BR"));

  return (
    <div className="space-y-6">
      <TeamTabs active="pessoas" />
      <PageHeader title="Equipe" description="Quem tem acesso ao LIBARA OS e com qual perfil.">
        {manages && <ButtonLink href="/admin/equipe/novo">Novo acesso</ButtonLink>}
      </PageHeader>
      <Card>
        <ul className="stagger-list divide-y divide-neutral-100">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-0 flex-1 basis-64 text-sm">
                <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                  {m.full_name || m.email}
                  {m.id === session.userId && <span className="font-normal text-neutral-500">(você)</span>}
                  {!m.is_active && <Badge tone="red">Desativado</Badge>}
                </p>
                <p className="mt-0.5 break-words text-neutral-600">{m.email}{m.phone && ` · ${formatPhone(m.phone)}`}</p>
              </div>
              <div className="basis-64 text-sm">
                <p className="font-medium text-neutral-900">{STAFF_ROLE_LABEL[m.staff_role]}</p>
                <p className="text-neutral-600">{STAFF_ROLE_DESCRIPTION[m.staff_role]}</p>
              </div>
              {manages && (
                <Link href={`/admin/equipe/${m.id}`} aria-label={`Gerenciar ${m.full_name || m.email}`}
                  className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50">
                  Gerenciar
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
