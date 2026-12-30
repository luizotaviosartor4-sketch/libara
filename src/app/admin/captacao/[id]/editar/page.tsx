import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { moneyText } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { campaignSources, leadOptions } from "../../../aquisicao/options";
import { usedTags } from "../../../aquisicao/query";
import { categoryOptions, categoryTree } from "../../../produtos/options";
import { SupplierLeadForm } from "../../form";

export const metadata: Metadata = { title: "Editar fornecedor em captação" };

export default async function EditSupplierLeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("crm.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: l, error } = await supabase.from("supplier_leads").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!l) notFound();
  const [{ team }, categories, tags, sources] = await Promise.all([leadOptions({ owner: l.owner_id }), categoryTree(supabase, l.category_id), usedTags(supabase, "supplier_leads"), campaignSources("supplier")]);
  const phone = (n: string | null) => (n ? formatPhone(n) : "");
  return (
    <div className="space-y-6 lg:max-w-4xl">
      <Link href={`/admin/captacao/${id}`} className="back-link">Voltar para a ficha</Link>
      <PageHeader title={`Editar ${l.company_name}`} />
      <SupplierLeadForm id={id} team={team} categories={categoryOptions(categories)} tags={tags} sources={sources} initial={{
        company_name: l.company_name, document: l.document ? formatDocument(l.document) : "", contact_name: l.contact_name ?? "", phone: phone(l.phone), whatsapp: phone(l.whatsapp), email: String(l.email ?? ""),
        city: l.city ?? "", state: l.state ?? "", products: l.products ?? "", category_id: l.category_id ?? "", quantity: l.quantity === null ? "" : l.quantity.toLocaleString("pt-BR", { maximumFractionDigits: 3, useGrouping: false }), unit: l.unit,
        asked_value: l.asked_value === null ? "" : moneyText(l.asked_value), condition: l.condition ?? "", idle_time: l.idle_time ?? "", resale_note: l.resale_note ?? "", evidence: l.evidence, evidence_note: l.evidence_note ?? "", source: l.source ?? "", owner_id: l.owner_id ?? "",
        notes: l.notes ?? "", tags: l.tags.join(", "), legal_basis: l.legal_basis ?? "", contact_kind: l.contact_kind ?? "", obtained_on: l.obtained_on ?? "",
      }} />
    </div>
  );
}
