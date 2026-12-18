import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin";
import { can, requireStaff } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PricingHeader } from "../tabs";
import { Simulator } from "./simulator";

export const metadata: Metadata = { title: "Simulador de preço" };

export default async function SimulatorPage({ searchParams }: { searchParams: Promise<{ cliente?: string; sku?: string }> }) {
  const session = await requireStaff();
  const pricing = can(session, "pricing.write");
  if (!pricing && !can(session, "customers.read")) redirect("/admin/sem-permissao");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("id, legal_name, trade_name").eq("status", "approved").order("legal_name").limit(1000);
  const customers = ((data ?? []) as { id: string; legal_name: string; trade_name: string | null }[]).map((c) => ({
    id: c.id, name: c.trade_name ? `${c.trade_name} (${c.legal_name})` : c.legal_name,
  }));

  return (
    <div className="space-y-6">
      {pricing ? (
        <PricingHeader active="simulador" description="Veja o preço de qualquer produto para qualquer cliente aprovado, com o detalhe de cada desconto." />
      ) : (
        <PageHeader title="Simulador de preço" description="Veja o preço de qualquer produto para um cliente aprovado." />
      )}
      <Simulator customers={customers} defaults={{ customer: sp.cliente, sku: sp.sku }} />
    </div>
  );
}
