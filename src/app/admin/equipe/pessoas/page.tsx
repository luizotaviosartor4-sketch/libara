import type { Metadata } from "next";
import Link from "next/link";
import { Badge, buttonClass, ButtonLink } from "@/components/ui";
import { Avatar } from "../../clientes/parts";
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
      <PageHeader title="Equipe" description="Quem tem acesso ao LIBARA OS e com qual perfil.">
        <TeamTabs active="pessoas" />
        {manages && <ButtonLink href="/admin/equipe/novo" className="mt-4">Novo acesso</ButtonLink>}
      </PageHeader>
      <ul className="stagger-list grid grid-cols-1 gap-3 lg:grid-cols-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-start gap-3.5 rounded-2xl border border-neutral-200/80 bg-white p-4 text-sm shadow-card">
            <Avatar name={m.full_name || m.email || "?"} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold leading-snug text-navy-950">
                <span className="min-w-0 break-words">{m.full_name || m.email}</span>
                {m.id === session.userId && <span className="text-sm font-normal text-neutral-600">(você)</span>}
                {!m.is_active && <Badge tone="red">Desativado</Badge>}
              </p>
              <p className="mt-0.5 break-words text-neutral-600">{m.email}{m.phone && ` · ${formatPhone(m.phone)}`}</p>
              <p className="mt-3 font-medium text-navy-950">{STAFF_ROLE_LABEL[m.staff_role]}</p>
              <p className="text-neutral-600">{STAFF_ROLE_DESCRIPTION[m.staff_role]}</p>
              {manages && <Link href={`/admin/equipe/${m.id}`} aria-label={`Gerenciar ${m.full_name || m.email}`} className={buttonClass("outline", "sm", "mt-3")}>Gerenciar</Link>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
