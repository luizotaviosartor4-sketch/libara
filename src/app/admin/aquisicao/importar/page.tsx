import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui";
import { SideIcon } from "@/components/ui/side";
import { PageHeader } from "@/components/ui/page-header";
import { AUDIENCES, type Audience } from "@/lib/acquisition";
import { requireStaff } from "@/lib/auth/session";
import { todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/format";
import { campaignSources, leadOptions } from "../options";
import { usedTags } from "../query";
import { ImportLeads } from "./import-leads";

export const metadata: Metadata = { title: "Importar contatos" };

export default async function ImportLeadsPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const session = await requireStaff("crm.write");
  const audience: Audience = (await searchParams).tipo === "fornecedores" ? "supplier" : "buyer", buyer = audience === "buyer";
  const [options, tags, sources] = await Promise.all([leadOptions(), usedTags(await createClient(), buyer ? "leads" : "supplier_leads"), campaignSources(audience)]);
  return (
    <div className="lg:max-w-3xl space-y-6">
      <Link href={buyer ? "/admin/aquisicao" : "/admin/captacao"} className="back-link">{buyer ? "Voltar para os leads" : "Voltar para a captação"}</Link>
      <PageHeader title="Importar PDF ou planilha" description="Traga sua lista em PDF, Excel ou Google Planilhas. Você confere tudo antes de cadastrar.">
        <nav aria-label="Quem está na lista" className="grid max-w-md grid-cols-2 rounded-2xl bg-white/10 p-1">
          {(["buyer", "supplier"] as const).map((a) => <Link key={a} href={`/admin/aquisicao/importar${a === "supplier" ? "?tipo=fornecedores" : ""}`} aria-current={a === audience ? "page" : undefined} className={cn("flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium transition active:scale-95", a === audience ? "bg-white text-navy-950" : "text-white hover:bg-white/10")}><SideIcon side={a} />{AUDIENCES[a].label}</Link>)}
        </nav>
        <p className="mt-2 text-sm text-navy-100">{buyer ? "Lojas que compram da LIBARA." : "Empresas que vendem mercadoria para a LIBARA."}</p>
        <ButtonLink href="/admin/aquisicao/importacoes" variant="outlineInverted" size="sm" className="mt-4">Histórico de importações</ButtonLink>
      </PageHeader>
      <ImportLeads key={audience} audience={audience} me={session.userId} today={todayBR()} {...options} tags={tags} sources={sources} />
    </div>
  );
}
