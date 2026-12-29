import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { campaignSources, leadOptions } from "../../aquisicao/options";
import { usedTags } from "../../aquisicao/query";
import { categoryOptions, categoryTree } from "../../produtos/options";
import { SupplierLeadForm } from "../form";

export const metadata: Metadata = { title: "Novo fornecedor em captação" };

export default async function NewSupplierLeadPage() {
  const session = await requireStaff("crm.write"), supabase = await createClient();
  const [{ team }, categories, tags, sources] = await Promise.all([leadOptions(), categoryTree(supabase), usedTags(supabase, "supplier_leads"), campaignSources("supplier")]);
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href="/admin/captacao" className="back-link">Voltar para a captação</Link>
      <PageHeader title="Novo fornecedor em captação" description="Só o nome da empresa é obrigatório. Ela entra no funil em “Novo”." />
      <SupplierLeadForm initial={{ owner_id: session.userId, obtained_on: todayBR(), unit: "un", evidence: "unverified" }} team={team} categories={categoryOptions(categories)} tags={tags} sources={sources} />
    </div>
  );
}
