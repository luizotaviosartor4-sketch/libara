import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { can, requireStaff } from "@/lib/auth/session";
import { addDays, todayBR } from "@/lib/proposals";
import { createClient } from "@/lib/supabase/server";
import { ProposalEditor, type Targets } from "../editor";
import { proposalSettings } from "../settings";

export const metadata: Metadata = { title: "Nova proposta" };

export default async function NewProposalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireStaff("crm.write");
  const sp = await searchParams;
  const asOrder = sp.pedido === "1";
  const supabase = await createClient();
  const [deals, customers, settings] = await Promise.all([
    supabase.from("opportunities").select("id, title, customer_id, leads(company_name), customers(legal_name, trade_name), pipeline_stages!inner(is_won, is_lost)")
      .eq("pipeline_stages.is_won", false).eq("pipeline_stages.is_lost", false).order("created_at", { ascending: false }).limit(1000),
    supabase.from("customers").select("id, legal_name, trade_name").in("status", ["approved", "pending"]).order("legal_name").limit(1000),
    proposalSettings(supabase),
  ]);
  const failed = deals.error ?? customers.error;
  if (failed) throw new Error(failed.message);

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "pt-BR");
  // Pedido é só para quem já é cliente.
  const open = deals.data!.filter((d) => !asOrder || d.customer_id).map((d) => {
    const party = d.customers?.trade_name || d.customers?.legal_name || d.leads?.company_name || d.title;
    return { id: `o:${d.id}`, name: d.title === party ? party : `${party} · ${d.title}`, customer: d.customer_id };
  }).sort(byName);
  const busy = new Set(open.map((o) => o.customer));
  const idle = customers.data!.filter((c) => !busy.has(c.id)).map((c) => ({ id: `c:${c.id}`, name: c.trade_name || c.legal_name })).sort(byName);
  const targets: Targets = [{ label: "Em negociação", options: open.map(({ id, name }) => ({ id, name })) }, { label: "Clientes sem negociação aberta", options: idle }].filter((g) => g.options.length);
  const wanted = typeof sp.negociacao === "string" ? `o:${sp.negociacao}` : typeof sp.cliente === "string" ? `c:${sp.cliente}` : "";
  // Cliente que já negocia: usa a negociação aberta mais recente.
  const target = wanted.startsWith("c:") ? deals.data!.find((d) => d.customer_id === wanted.slice(2))?.id : undefined;
  const all = targets.flatMap((g) => g.options.map((o) => o.id));
  const chosen = [target ? `o:${target}` : wanted].find((t) => all.includes(t)) ?? "";

  const back = asOrder ? "/admin/pedidos" : "/admin/negociacoes";
  return (
    <div className="space-y-6">
      <Link href={back} className="block w-fit text-sm font-medium text-accent-700 hover:underline">{asOrder ? "Voltar para os pedidos" : "Voltar para as negociações"}</Link>
      <PageHeader title={asOrder ? "Novo pedido" : "Nova proposta"} description={targets.length ? (asOrder ? "O estoque é reservado na hora. Vira venda quando você confirmar." : undefined) : asOrder ? "Cadastre um cliente antes: em CRM, ou transformando um lead em cliente." : "Cadastre um lead ou um cliente antes: toda proposta é para alguém."} />
      <ProposalEditor target={chosen} targets={targets} lines={[]} limit={settings.max_discount} canApprove={can(session, "pricing.write")} back={back} asOrder={asOrder}
        terms={{ valid_until: addDays(todayBR(), settings.valid_days), payment_terms: "", delivery_terms: "", conditions: "", shipping_amount: "" }} />
    </div>
  );
}
