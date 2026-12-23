import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { leadOptions } from "../options";
import { ImportLeads } from "./import-leads";

export const metadata: Metadata = { title: "Importar leads" };

export default async function ImportLeadsPage() {
  const session = await requireStaff("crm.write");
  const options = await leadOptions();
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/admin/aquisicao" className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para os leads</Link>
      <PageHeader title="Importar planilha" description="Traga sua lista de lojas do Excel ou do Google Planilhas. Você confere tudo antes de cadastrar." />
      <ImportLeads me={session.userId} {...options} />
    </div>
  );
}
