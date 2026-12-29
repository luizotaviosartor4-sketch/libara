import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { LeadForm } from "../lead-form";
import { campaignSources, leadOptions } from "../options";
import { usedTags } from "../query";

export const metadata: Metadata = { title: "Novo lead" };

export default async function NewLeadPage() {
  const session = await requireStaff("crm.write");
  const [options, tags, sources] = await Promise.all([leadOptions(), usedTags(await createClient(), "leads"), campaignSources("buyer")]);
  return (
    <div className="lg:max-w-4xl space-y-6">
      <Link href="/admin/aquisicao" className="back-link">Voltar para os leads</Link>
      <PageHeader title="Novo lead" description="Só o nome da loja é obrigatório. O lead entra no funil em “Lead identificado”." />
      <LeadForm tags={tags} sources={sources} initial={{ owner_id: session.userId, obtained_on: todayBR() }} {...options} />
    </div>
  );
}
