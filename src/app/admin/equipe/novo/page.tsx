import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { assignableRoles } from "@/lib/auth/assignable-roles";
import { requireStaff } from "@/lib/auth/session";
import { NewStaffForm } from "./new-staff-form";

export const metadata: Metadata = { title: "Novo acesso" };

export default async function NewStaffPage() {
  await requireStaff("staff.manage");
  return (
    <div className="space-y-6">
      <Link href="/admin/equipe/pessoas" className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para a equipe</Link>
      <PageHeader title="Novo acesso" description="A pessoa entra com uma senha provisória, gerada aqui, e pode trocá-la no menu." />
      <NewStaffForm roles={await assignableRoles()} />
    </div>
  );
}
