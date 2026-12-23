import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils/format";
import { leadOptions } from "../../../aquisicao/options";
import { CustomerForm } from "./customer-form";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("customers.write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: c, error } = await supabase.from("customers").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!c) notFound();
  const options = await leadOptions({ segment: c.segment_id, owner: c.assigned_seller_id });
  return (
    <div className="max-w-4xl space-y-6">
      <Link href={`/admin/clientes/${id}`} className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para o cliente</Link>
      <PageHeader title={`Editar ${c.trade_name || c.legal_name}`} />
      <CustomerForm id={id} person={c.person_type} {...options} initial={{
        customer_type: c.customer_type, legal_name: c.legal_name, trade_name: c.trade_name ?? "", contact_name: c.contact_name,
        email: String(c.email), phone: formatPhone(c.phone), state_registration: c.state_registration ?? "", website: c.website ?? "",
        monthly_volume_estimate: c.monthly_volume_estimate === null ? "" : Number(c.monthly_volume_estimate).toLocaleString("pt-BR", { minimumFractionDigits: 2 }),
        segment_id: c.segment_id ?? "", assigned_seller_id: c.assigned_seller_id ?? "",
      }} />
    </div>
  );
}
