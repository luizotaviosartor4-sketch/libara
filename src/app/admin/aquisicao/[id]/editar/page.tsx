import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { LeadForm } from "../../lead-form";
import { campaignSources, leadOptions } from "../../options";
import { usedTags } from "../../query";

export const metadata: Metadata = { title: "Editar lead" };

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("crm.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: lead, error } = await supabase.from("leads").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!lead) notFound();

  const [options, tags, sources] = await Promise.all([leadOptions({ segment: lead.segment_id, owner: lead.owner_id }), usedTags(supabase, "leads"), campaignSources("buyer")]);
  const potential = lead.purchase_potential === null ? ""
    : Number(lead.purchase_potential).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
  return (
    <div className="lg:max-w-4xl space-y-6">
      <Link href={`/admin/aquisicao/${id}`} className="back-link">Voltar para o lead</Link>
      <PageHeader title={`Editar ${lead.company_name}`} />
      <LeadForm id={id} {...options} tags={tags} sources={sources} initial={{
        company_name: lead.company_name, document: lead.document ? formatDocument(lead.document) : "", contact_name: lead.contact_name ?? "", email: String(lead.email ?? ""),
        phone: lead.phone ? formatPhone(lead.phone) : "", whatsapp: lead.whatsapp ? formatPhone(lead.whatsapp) : "",
        city: lead.city ?? "", state: lead.state ?? "", segment_id: lead.segment_id ?? "", products_sold: lead.products_sold ?? "",
        purchase_potential: potential, rating: lead.rating ?? "", source: lead.source ?? "", owner_id: lead.owner_id ?? "", notes: lead.notes ?? "",
        tags: lead.tags.join(", "), legal_basis: lead.legal_basis ?? "", contact_kind: lead.contact_kind ?? "", obtained_on: lead.obtained_on ?? "",
      }} />
    </div>
  );
}
