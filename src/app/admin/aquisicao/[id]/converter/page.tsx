import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, ButtonLink, Card, StoreScene } from "@/components/ui";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDocument } from "@/lib/validation/documents";
import { formatPhone } from "@/lib/utils/format";
import { ConvertForm } from "./convert-form";

export const metadata: Metadata = { title: "Transformar em cliente" };

export default async function ConvertLeadPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireStaff("crm.read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: lead, error } = await supabase.from("leads")
    .select("id, company_name, contact_name, email, phone, whatsapp, document, status, converted_customer_id").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!lead) notFound();
  const back = <Link href={`/admin/aquisicao/${id}`} className="block w-fit text-sm font-medium text-accent-700 hover:underline">Voltar para o lead</Link>;

  if (lead.converted_customer_id) {
    const { data: customer, error: failed } = await supabase.from("customers")
      .select("legal_name, trade_name, document, status").eq("id", lead.converted_customer_id).maybeSingle();
    if (failed) throw new Error(failed.message);
    const existed = (await searchParams).existente === "1";
    return (
      <div className="max-w-xl space-y-6">
        {back}
        <Card className="overflow-hidden px-6 pb-9 pt-7 text-center">
          <StoreScene className="mx-auto w-52" />
          <h1 className="mt-4 text-xl font-semibold text-navy-950">{customer?.trade_name || customer?.legal_name || lead.company_name} é cliente da LIBARA</h1>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-neutral-600">
            {existed && "Este documento já estava cadastrado: o lead foi ligado ao cliente existente, sem mudar os dados dele. "}
            {customer?.status === "pending" ? "O cadastro aguarda a aprovação de quem libera clientes."
              : customer?.status === "approved" ? "O cadastro está aprovado."
              : customer ? "Atenção: este cliente não está liberado para comprar. Veja o motivo no cadastro." : ""}
          </p>
          {customer && (
            <ButtonLink className="mt-5" href={`/admin/clientes?${new URLSearchParams({ status: customer.status, q: formatDocument(customer.document) })}`}>Ver cliente</ButtonLink>
          )}
        </Card>
      </div>
    );
  }

  const allowed = can(session, "crm.write") && can(session, "customers.write");
  return (
    <div className="max-w-3xl space-y-6">
      {back}
      <PageHeader title="Transformar em cliente" description={`Complete os dados de ${lead.company_name}. O histórico de contatos vai junto.`} />
      {!allowed ? <Alert tone="warning">Seu perfil não permite cadastrar clientes. Peça a quem cuida do comercial.</Alert>
        : lead.status === "discarded" ? <Alert tone="warning" title="Lead perdido">Para transformar em cliente, primeiro mude a etapa do funil no cadastro do lead.</Alert>
        : (
          <ConvertForm id={id} approves={can(session, "customers.approve")} initial={{
            customer_type: "retailer", person_type: lead.document?.length === 11 ? "PF" : "PJ", document: lead.document ? formatDocument(lead.document) : "",
            legal_name: "", trade_name: lead.company_name, contact_name: lead.contact_name ?? "", email: String(lead.email ?? ""),
            phone: lead.whatsapp || lead.phone ? formatPhone((lead.whatsapp || lead.phone)!) : "", state_registration: "",
          }} />
        )}
    </div>
  );
}
