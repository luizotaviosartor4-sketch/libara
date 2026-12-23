import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { formatDocument } from "@/lib/validation/documents";
import { SupplierForm } from "../../supplier-form";

export const metadata: Metadata = { title: "Editar fornecedor" };

export default async function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("suppliers.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [supplier, segments] = await Promise.all([
    supabase.from("v_suppliers").select("*").eq("id", id).maybeSingle(),
    supabase.from("segments").select("id, name, active").order("name"),
  ]);
  const failed = supplier.error ?? segments.error;
  if (failed) throw new Error(failed.message);
  const s = supplier.data;
  if (!s) notFound();
  const chosen = s.segment_ids ?? [];
  return (
    <div className="max-w-4xl space-y-6">
      <Link href={`/admin/fornecedores/${id}`} className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para o fornecedor</Link>
      <PageHeader title={`Editar ${s.name}`} />
      <SupplierForm id={id} back={`/admin/fornecedores/${id}`} chosen={chosen}
        // Segmento desativado continua na lista se já estiver marcado.
        segments={segments.data!.filter((x) => x.active || chosen.includes(x.id)).map((x) => ({ id: x.id, name: String(x.name) }))}
        initial={{
          legal_name: s.legal_name ?? "", trade_name: s.trade_name ?? "", document: s.document ? formatDocument(s.document) : "", contact_name: s.contact_name ?? "",
          whatsapp: formatPhone(s.whatsapp ?? ""), phone: formatPhone(s.phone ?? ""), email: s.email ?? "", website: s.website ?? "", city: s.city ?? "", state: s.state ?? "",
          products_available: s.products_available ?? "", lead_time_days: s.lead_time_days?.toString() ?? "", payment_terms: s.payment_terms ?? "",
          commercial_conditions: s.commercial_conditions ?? "", notes: s.notes ?? "",
        }} />
    </div>
  );
}
